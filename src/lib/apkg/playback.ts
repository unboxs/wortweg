// 播放牌组里的原声。没有文件就返回 missing，调用方再决定要不要用系统朗读。
// 慢速是同一段音频的 playbackRate，不另取文件、也不改 src。
// 滑动后自动朗读必须复用「在用户手势里已经 play() 过」的同一个 <audio>：
// 每次 new Audio() 再等 IndexedDB 之后 play()，会被自动播放策略拦住，
// 胶囊却已经进了播放态，听起来就像「亮着但不发声」。

import { publishTtsStatus, stopSpeaking } from '../tts'
import { getMediaBlob } from './storage'

let token = 0
let current: HTMLAudioElement | null = null
let finishCurrent: (() => void) | null = null
let shared: HTMLAudioElement | null = null
let primed = false
const objectUrls = new Map<string, string>()
const blobCache = new Map<string, Promise<Blob | null>>()

const SILENT_WAV =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA'

export type DeckPlayEnd = 'ended' | 'stopped' | 'missing' | 'error' | 'slow-failed' | 'blocked'

export type DeckPlayPhase = 'normal' | 'slow'

export interface DeckPlayOpts {
  /** 常速结束后，把同一元素的 playbackRate 改成这个倍速再播一遍。 */
  thenSlow?: number
  onLoading?: () => void
  onPlaying?: (phase: DeckPlayPhase) => void
}

function playbackRateFor(rate: number): number {
  if (!Number.isFinite(rate) || rate <= 0) return 1
  return rate
}

function mediaKey(deckId: string, name: string): string {
  return `${deckId}\u0000${name}`
}

function loadBlob(deckId: string, name: string): Promise<Blob | null> {
  const key = mediaKey(deckId, name)
  const hit = blobCache.get(key)
  if (hit) return hit
  const pending = getMediaBlob(deckId, name).then((blob) => {
    if (!blob || blob.size === 0) {
      blobCache.delete(key)
      return null
    }
    return blob
  }).catch((error) => {
    blobCache.delete(key)
    throw error
  })
  blobCache.set(key, pending)
  return pending
}

export function prefetchDeckAudio(deckId: string, name: string): void {
  if (!deckId.trim() || !name.trim()) return
  void loadBlob(deckId, name).catch(() => {
    /* 预取失败时正式播放再走一遍 */
  })
}

function disarmCurrent(): void {
  const audio = current
  const finish = finishCurrent
  current = null
  finishCurrent = null
  if (audio) {
    audio.onended = null
    audio.onerror = null
    try {
      audio.pause()
    } catch {
      /* 已经拆掉的元素不必再管 */
    }
  }
  finish?.()
}

export function stopDeckAudio(): void {
  token++
  disarmCurrent()
}

function openAudio(): HTMLAudioElement {
  const audio = new Audio()
  audio.preload = 'auto'
  try {
    audio.preservesPitch = true
  } catch {
    /* 个别环境没有这个开关，倍速仍然要设 */
  }
  const inline = audio as HTMLAudioElement & { playsInline?: boolean }
  inline.playsInline = true
  if (typeof audio.setAttribute === 'function') {
    audio.setAttribute('playsinline', 'true')
    audio.setAttribute('webkit-playsinline', 'true')
  }
  return audio
}

function attachToDocument(audio: HTMLAudioElement): void {
  if (typeof document === 'undefined' || !document.body) return
  try {
    if (!document.body.contains(audio)) document.body.appendChild(audio)
  } catch {
    /* 测试里的假 Audio 不是 Node，挂不上就算了 */
  }
}

export function ensureSharedDeckAudio(): HTMLAudioElement {
  if (shared) {
    attachToDocument(shared)
    return shared
  }
  const audio = openAudio()
  if (typeof document !== 'undefined' && document.body) {
    audio.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none;'
  }
  attachToDocument(audio)
  shared = audio
  return audio
}

/**
 * 在点击 / 触摸的同一调用栈里调用。先对共享 <audio> 发起 play()，
 * 后面异步取到牌组文件再换 src 时，浏览器才会允许继续播。
 * 正在播词时不要打断。
 */
export function primeDeckAudio(): void {
  const audio = ensureSharedDeckAudio()
  if (current === audio && finishCurrent) return
  if (primed) return
  try {
    if (!audio.src) audio.src = SILENT_WAV
    const pending = audio.play()
    primed = true
    if (pending && typeof pending.then === 'function') {
      pending
        .then(() => {
          try {
            if (current !== audio) audio.pause()
          } catch {
            /* ignore */
          }
        })
        .catch(() => {
          primed = false
        })
    }
  } catch {
    primed = false
  }
}

export function isDeckAudioPrimed(): boolean {
  return primed
}

/** 测试用：丢掉共享元素，避免用例之间串状态。 */
export function resetSharedDeckAudio(): void {
  stopDeckAudio()
  if (shared) {
    try {
      shared.pause()
    } catch {
      /* ignore */
    }
    try {
      shared.removeAttribute('src')
    } catch {
      /* ignore */
    }
    if (typeof document !== 'undefined' && shared.parentNode) {
      try {
        shared.parentNode.removeChild(shared)
      } catch {
        /* ignore */
      }
    }
  }
  shared = null
  primed = false
  blobCache.clear()
}

function releaseShared(audio: HTMLAudioElement, url: string): void {
  if (current === audio) {
    current = null
    finishCurrent = null
  }
  audio.onended = null
  audio.onerror = null
  try {
    audio.pause()
  } catch {
    /* ignore */
  }
  try {
    URL.revokeObjectURL(url)
  } catch {
    /* ignore */
  }
}

function isBlockedError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  return 'name' in error && String((error as { name: unknown }).name) === 'NotAllowedError'
}

function passFailure(error: unknown, my: number): 'blocked' | 'error' | 'stopped' {
  if (my !== token) return 'stopped'
  return isBlockedError(error) ? 'blocked' : 'error'
}

/**
 * 播完一遍。playbackRate 要在 loadedmetadata 之后再写一次：
 * 有的浏览器会在元数据到达时把倍速打回 1。
 */
function runPass(
  audio: HTMLAudioElement,
  my: number,
  rate: number,
  assignSrc?: string,
  onPlaying?: () => void,
): Promise<'ended' | 'error' | 'stopped' | 'blocked'> {
  if (my !== token) return Promise.resolve('stopped')
  const apply = () => {
    try {
      audio.playbackRate = rate
    } catch {
      /* 元数据还没到时，个别浏览器会拒绝 */
    }
  }
  return new Promise((resolve) => {
    let settled = false
    let announced = false
    const finish = (value: 'ended' | 'error' | 'stopped' | 'blocked') => {
      if (settled) return
      settled = true
      audio.removeEventListener('loadedmetadata', apply)
      audio.removeEventListener('playing', onStart)
      if (finishCurrent === onStop) finishCurrent = null
      resolve(value)
    }
    const onStop = () => finish('stopped')
    const onStart = () => {
      if (announced || my !== token) return
      announced = true
      primed = true
      onPlaying?.()
    }
    finishCurrent = onStop
    audio.onended = () => finish(my === token ? 'ended' : 'stopped')
    audio.onerror = () => finish(my === token ? 'error' : 'stopped')
    audio.addEventListener('playing', onStart)
    // 先挂上监听再设 src。有的浏览器会在元数据到达时把 playbackRate 打回 1。
    audio.addEventListener('loadedmetadata', apply)
    if (assignSrc) audio.src = assignSrc
    apply()
    let started: Promise<void> | undefined
    try {
      const pending = audio.play()
      if (pending && typeof pending.then === 'function') {
        started = pending.then(() => {
          apply()
          onStart()
        })
      } else {
        onStart()
      }
    } catch (error) {
      finish(passFailure(error, my))
      return
    }
    started?.catch((error) => finish(passFailure(error, my)))
  })
}

export async function playDeckAudio(
  deckId: string,
  name: string,
  rate: number,
  opts?: DeckPlayOpts,
): Promise<DeckPlayEnd> {
  const my = ++token
  disarmCurrent()
  opts?.onLoading?.()
  let blob: Blob | null
  try {
    blob = await loadBlob(deckId, name)
  } catch {
    return my === token ? 'error' : 'stopped'
  }
  if (my !== token) return 'stopped'
  if (!blob || blob.size === 0) return 'missing'
  stopSpeaking()
  if (my !== token) return 'stopped'

  let url: string
  try {
    url = URL.createObjectURL(blob)
  } catch {
    return my === token ? 'error' : 'stopped'
  }
  if (my !== token) {
    URL.revokeObjectURL(url)
    return 'stopped'
  }

  const audio = ensureSharedDeckAudio()
  current = audio
  const normal = playbackRateFor(rate)
  const slow =
    opts?.thenSlow != null && Number.isFinite(opts.thenSlow) && opts.thenSlow > 0 ? opts.thenSlow : null
  try {
    const first = await runPass(audio, my, normal, url, () => opts?.onPlaying?.('normal'))
    if (first === 'stopped') return 'stopped'
    if (first === 'blocked') return 'blocked'
    if (first !== 'ended') return 'error'
    publishTtsStatus({ state: 'ok' })
    if (slow == null || my !== token) return my === token ? 'ended' : 'stopped'
    try {
      audio.currentTime = 0
    } catch {
      /* 同一元素接着慢放，不换 src */
    }
    const second = await runPass(audio, my, slow, undefined, () => opts?.onPlaying?.('slow'))
    if (second === 'stopped') return 'stopped'
    if (second !== 'ended') return 'slow-failed'
    return 'ended'
  } finally {
    releaseShared(audio, url)
  }
}

export async function mediaObjectUrl(deckId: string, name: string): Promise<string | null> {
  const key = mediaKey(deckId, name)
  const cached = objectUrls.get(key)
  if (cached) return cached
  const blob = await loadBlob(deckId, name)
  if (!blob || blob.size === 0) return null
  const url = URL.createObjectURL(blob)
  objectUrls.set(key, url)
  return url
}

export function revokeDeckObjectUrls(deckId: string): void {
  const prefix = `${deckId}\u0000`
  for (const [key, url] of objectUrls) {
    if (!key.startsWith(prefix)) continue
    URL.revokeObjectURL(url)
    objectUrls.delete(key)
  }
  for (const key of [...blobCache.keys()]) {
    if (key.startsWith(prefix)) blobCache.delete(key)
  }
}

export function revokeAllObjectUrls(): void {
  for (const url of objectUrls.values()) URL.revokeObjectURL(url)
  objectUrls.clear()
  blobCache.clear()
  stopDeckAudio()
}

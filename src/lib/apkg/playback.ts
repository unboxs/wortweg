// 播放牌组里的原声。没有文件就返回 missing，调用方再决定要不要用系统朗读。
// 慢速是同一段音频的 playbackRate，不另取文件、也不改 src。

import { publishTtsStatus, stopSpeaking } from '../tts'
import { getMediaBlob } from './storage'

let token = 0
let current: HTMLAudioElement | null = null
let finishCurrent: (() => void) | null = null
const objectUrls = new Map<string, string>()

export type DeckPlayEnd = 'ended' | 'stopped' | 'missing' | 'error' | 'slow-failed'

export interface DeckPlayOpts {
  /** 常速结束后，把同一元素的 playbackRate 改成这个倍速再播一遍。 */
  thenSlow?: number
}

function playbackRateFor(rate: number): number {
  if (!Number.isFinite(rate) || rate <= 0) return 1
  return rate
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

function detach(audio: HTMLAudioElement, url: string): void {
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

/**
 * 播完一遍。playbackRate 要在 loadedmetadata 之后再写一次：
 * 有的浏览器会在元数据到达时把倍速打回 1。
 */
function runPass(
  audio: HTMLAudioElement,
  my: number,
  rate: number,
  assignSrc?: string,
): Promise<'ended' | 'error' | 'stopped'> {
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
    const finish = (value: 'ended' | 'error' | 'stopped') => {
      if (settled) return
      settled = true
      audio.removeEventListener('loadedmetadata', apply)
      if (finishCurrent === onStop) finishCurrent = null
      resolve(value)
    }
    const onStop = () => finish('stopped')
    finishCurrent = onStop
    audio.onended = () => finish(my === token ? 'ended' : 'stopped')
    audio.onerror = () => finish(my === token ? 'error' : 'stopped')
    // 先挂上监听再设 src。有的浏览器会在元数据到达时把 playbackRate 打回 1。
    audio.addEventListener('loadedmetadata', apply)
    if (assignSrc) audio.src = assignSrc
    apply()
    let started: Promise<void> | undefined
    try {
      const pending = audio.play()
      if (pending && typeof pending.then === 'function') started = pending.then(() => apply())
    } catch {
      finish(my === token ? 'error' : 'stopped')
      return
    }
    started?.catch(() => finish(my === token ? 'error' : 'stopped'))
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
  let blob: Blob | null
  try {
    blob = await getMediaBlob(deckId, name)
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

  const audio = openAudio()
  current = audio
  const normal = playbackRateFor(rate)
  const slow =
    opts?.thenSlow != null && Number.isFinite(opts.thenSlow) && opts.thenSlow > 0 ? opts.thenSlow : null
  try {
    const first = await runPass(audio, my, normal, url)
    if (first === 'stopped') return 'stopped'
    if (first !== 'ended') return 'error'
    publishTtsStatus({ state: 'ok' })
    if (slow == null || my !== token) return my === token ? 'ended' : 'stopped'
    try {
      audio.currentTime = 0
    } catch {
      /* 同一元素接着慢放，不换 src */
    }
    const second = await runPass(audio, my, slow)
    if (second === 'stopped') return 'stopped'
    if (second !== 'ended') return 'slow-failed'
    return 'ended'
  } finally {
    detach(audio, url)
  }
}

export async function mediaObjectUrl(deckId: string, name: string): Promise<string | null> {
  const key = `${deckId}\u0000${name}`
  const cached = objectUrls.get(key)
  if (cached) return cached
  const blob = await getMediaBlob(deckId, name)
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
}

export function revokeAllObjectUrls(): void {
  for (const url of objectUrls.values()) URL.revokeObjectURL(url)
  objectUrls.clear()
  stopDeckAudio()
}

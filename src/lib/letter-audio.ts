// 字母听写专用：播放打包的德语字母名录音。
// 录音：Jeuwre，来自 Wikimedia Commons，CC BY-SA 4.0（详见 public/audio/letters/ATTRIBUTION.md）。
// iOS Safari 要求 <audio> 先在用户手势里 play() 过，之后才能在非手势栈里出声，
// 因此这里复用一个挂在 document.body 上的元素，并用极短静音 WAV 预热。

const LETTER_FILES: Record<string, string> = {
  a: 'a', b: 'b', c: 'c', d: 'd', e: 'e', f: 'f', g: 'g', h: 'h',
  i: 'i', j: 'j', k: 'k', l: 'l', m: 'm', n: 'n', o: 'o', p: 'p',
  q: 'q', r: 'r', s: 's', t: 't', u: 'u', v: 'v', w: 'w', x: 'x',
  y: 'y', z: 'z', ä: 'ae', ö: 'oe', ü: 'ue', ß: 'sz',
}

/** 字母 → 本地录音地址；没有录音的字符返回 null（调用方应停止，不回退 TTS）。 */
export function letterClipSrc(letter: string): string | null {
  const name = LETTER_FILES[letter.toLowerCase()]
  return name ? `/audio/letters/${name}.mp3` : null
}

export const LETTER_CLIP_LETTERS: string[] = Object.keys(LETTER_FILES)

let el: HTMLAudioElement | null = null
let primed = false

// 极短静音 WAV，仅用于在用户手势里解锁 iOS 音频。
const SILENT_WAV =
  'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='

function getEl(): HTMLAudioElement | null {
  if (typeof document === 'undefined') return null
  if (!el) {
    el = document.createElement('audio')
    el.setAttribute('playsinline', '')
    el.preload = 'auto'
    el.style.position = 'absolute'
    el.style.width = '1px'
    el.style.height = '1px'
    el.style.opacity = '0'
    el.style.pointerEvents = 'none'
    document.body.appendChild(el)
  }
  return el
}

/** 必须在用户手势（pointerdown / click / keydown）里同步调用。 */
export function primeLetterAudio(): void {
  const node = getEl()
  if (!node || primed) return
  primed = true
  try {
    node.src = SILENT_WAV
    const p = node.play()
    if (p && typeof p.then === 'function') p.catch(() => {})
  } catch {
    /* 忽略：解锁失败时后续播放可能受限，但不影响其它浏览器 */
  }
}

/** 停止当前字母录音（不回退 TTS）。 */
export function stopLetterAudio(): void {
  if (!el) return
  el.pause()
  try {
    el.currentTime = 0
  } catch {
    /* ignore */
  }
}

function playClip(letter: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const node = getEl()
    const src = letterClipSrc(letter)
    if (!node || !src) {
      reject(new Error('no clip'))
      return
    }
    let settled = false
    let onEnded: () => void
    let onError: () => void
    const cleanup = () => {
      node.removeEventListener('ended', onEnded)
      node.removeEventListener('error', onError)
    }
    const settle = (ok: boolean) => {
      if (settled) return
      settled = true
      cleanup()
      if (ok) resolve()
      else reject(new Error('clip failed'))
    }
    onEnded = () => settle(true)
    onError = () => settle(false)
    node.addEventListener('ended', onEnded)
    node.addEventListener('error', onError)
    node.src = src
    try {
      const p = node.play()
      if (p && typeof p.then === 'function') {
        p.catch(() => settle(false))
      }
    } catch {
      settle(false)
    }
  })
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}

export interface LetterSequenceOpts {
  gapMs: number
  /** 返回 false 表示序列已被新的播放/退出取代，应立即停止。 */
  isCurrent: () => boolean
  onIndex: (i: number) => void
}

/** 逐字母播放单词的录音；任一字母缺录音或播放失败即停止，不回退 TTS。 */
export async function playLetterSequence(word: string, opts: LetterSequenceOpts): Promise<void> {
  const chars = [...word]
  for (let i = 0; i < chars.length; i++) {
    if (!opts.isCurrent()) return
    if (!letterClipSrc(chars[i])) return
    opts.onIndex(i)
    try {
      await playClip(chars[i])
    } catch {
      return
    }
    if (!opts.isCurrent()) return
    if (i < chars.length - 1) await sleep(opts.gapMs)
  }
}

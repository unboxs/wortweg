/**
 * 答题音效：WebAudio 合成，无音频资源、离线可用。
 * 答对 = 上行双音（E5→A5，愉悦确认）；答错 = 低频回落锯齿音（明确否定）。
 * 音量压低、时长短暂，只给生理反馈不干扰朗读；失败全部静默吞掉。
 */

export interface ToneSpec {
  freq: number
  offsetSec: number
  durationSec: number
  type: OscillatorType
  gain: number
}

export type SoundKind = 'correct' | 'wrong'

export function toneSpec(kind: SoundKind): ToneSpec[] {
  if (kind === 'correct') {
    return [
      { freq: 659.25, offsetSec: 0, durationSec: 0.09, type: 'sine', gain: 0.14 },
      { freq: 880, offsetSec: 0.07, durationSec: 0.16, type: 'sine', gain: 0.14 },
    ]
  }
  return [
    { freq: 196, offsetSec: 0, durationSec: 0.1, type: 'sawtooth', gain: 0.08 },
    { freq: 130.81, offsetSec: 0.09, durationSec: 0.18, type: 'sawtooth', gain: 0.08 },
  ]
}

let ctx: AudioContext | null = null

function audioContext(): AudioContext | null {
  try {
    if (typeof window === 'undefined') return null
    const AC =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return null
    ctx ??= new AC()
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined)
    return ctx
  } catch {
    return null
  }
}

export function playSound(kind: SoundKind, delayMs = 0): void {
  try {
    const ac = audioContext()
    if (!ac) return
    const t0 = ac.currentTime + Math.max(0, delayMs) / 1000
    for (const tone of toneSpec(kind)) {
      const osc = ac.createOscillator()
      const g = ac.createGain()
      const start = t0 + tone.offsetSec
      const end = start + tone.durationSec
      osc.type = tone.type
      osc.frequency.value = tone.freq
      g.gain.setValueAtTime(0, start)
      g.gain.linearRampToValueAtTime(tone.gain, start + 0.012)
      g.gain.exponentialRampToValueAtTime(0.001, end)
      osc.connect(g).connect(ac.destination)
      osc.start(start)
      osc.stop(end + 0.02)
    }
  } catch {
    /* 音效只是反馈层，不可用时静默 */
  }
}

/** delayMs：与德语朗读错开——答对延 300ms、答错延 650ms 让发音先行。 */
export function playCorrectSound(delayMs = 0): void {
  playSound('correct', delayMs)
}

export function playWrongSound(delayMs = 0): void {
  playSound('wrong', delayMs)
}

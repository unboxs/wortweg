import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { playDeckAudio, primeDeckAudio, resetSharedDeckAudio, stopDeckAudio } from './playback'
import { clearAllImported, putMedia } from './storage'

interface PlaySnap {
  rate: number
  time: number
  src: string
}

class FakeAudio {
  static instances: FakeAudio[] = []
  preload = ''
  preservesPitch = false
  currentTime = 0
  onended: (() => void) | null = null
  onerror: (() => void) | null = null
  playsInline = false
  plays: PlaySnap[] = []
  failNextPlay = false
  private srcValue = ''
  private rateValue = 1
  private listeners = new Map<string, Set<() => void>>()

  constructor() {
    FakeAudio.instances.push(this)
  }

  get src() {
    return this.srcValue
  }

  set src(value: string) {
    this.srcValue = value
    queueMicrotask(() => {
      // 模拟浏览器在元数据到达时把倍速打回 1。
      this.rateValue = 1
      this.listeners.get('loadedmetadata')?.forEach((fn) => fn())
    })
  }

  get playbackRate() {
    return this.rateValue
  }

  set playbackRate(value: number) {
    this.rateValue = value
  }

  addEventListener(type: string, fn: () => void) {
    const set = this.listeners.get(type) ?? new Set()
    set.add(fn)
    this.listeners.set(type, set)
  }

  removeEventListener(type: string, fn: () => void) {
    this.listeners.get(type)?.delete(fn)
  }

  pause() {}

  play() {
    if (this.failNextPlay) {
      this.failNextPlay = false
      return Promise.reject(new Error('play blocked'))
    }
    return Promise.resolve().then(() => {
      this.plays.push({ rate: this.rateValue, time: this.currentTime, src: this.srcValue })
      this.currentTime = 4
    })
  }
}

const originalCreate = URL.createObjectURL
const originalRevoke = URL.revokeObjectURL
let urls = 0

async function until(pred: () => boolean) {
  for (let i = 0; i < 30; i++) {
    if (pred()) return
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  throw new Error('timed out waiting for deck audio')
}

beforeEach(async () => {
  urls = 0
  FakeAudio.instances = []
  URL.createObjectURL = () => `blob:deck-${++urls}`
  URL.revokeObjectURL = () => {}
  globalThis.Audio = FakeAudio as unknown as typeof Audio
  resetSharedDeckAudio()
  await clearAllImported()
})

afterEach(() => {
  resetSharedDeckAudio()
  URL.createObjectURL = originalCreate
  URL.revokeObjectURL = originalRevoke
})

describe('deck audio playbackRate', () => {
  it('plays the same file at the normal rate and then the slow rate', async () => {
    await putMedia('deck-1', 'haus.mp3', new Blob([Uint8Array.from([1, 2, 3])], { type: 'audio/mpeg' }))
    const pending = playDeckAudio('deck-1', 'haus.mp3', 1.25, { thenSlow: 0.4 })
    await until(() => (FakeAudio.instances[0]?.plays.length ?? 0) >= 1)
    const audio = FakeAudio.instances[0]!
    expect(audio.preservesPitch).toBe(true)
    expect(audio.plays[0]).toMatchObject({ rate: 1.25, src: 'blob:deck-1' })
    audio.onended?.()
    await until(() => audio.plays.length >= 2)
    expect(audio.plays[1]).toEqual({ rate: 0.4, time: 0, src: 'blob:deck-1' })
    expect(urls).toBe(1)
    expect(FakeAudio.instances).toHaveLength(1)
    audio.onended?.()
    await expect(pending).resolves.toBe('ended')
  })

  it('returns missing without constructing audio when the note has no file', async () => {
    await expect(playDeckAudio('deck-1', 'missing.mp3', 1, { thenSlow: 0.6 })).resolves.toBe('missing')
    expect(FakeAudio.instances).toHaveLength(0)
    expect(urls).toBe(0)
  })

  it('reports a failed slow replay separately from a file that never started', async () => {
    await putMedia('deck-1', 'haus.mp3', new Blob([Uint8Array.from([1])], { type: 'audio/mpeg' }))
    const pending = playDeckAudio('deck-1', 'haus.mp3', 1, { thenSlow: 0.6 })
    await until(() => (FakeAudio.instances[0]?.plays.length ?? 0) >= 1)
    const audio = FakeAudio.instances[0]!
    audio.failNextPlay = true
    audio.onended?.()
    await expect(pending).resolves.toBe('slow-failed')
    expect(urls).toBe(1)
  })
})

describe('primed shared element autoplay', () => {
  it('reuses the element primed during a gesture, and actually calls play after the blob arrives', async () => {
    primeDeckAudio()
    expect(FakeAudio.instances).toHaveLength(1)
    const primed = FakeAudio.instances[0]!
    await putMedia('deck-1', 'haus.mp3', new Blob([Uint8Array.from([1, 2, 3])], { type: 'audio/mpeg' }))
    const phases: string[] = []
    const pending = playDeckAudio('deck-1', 'haus.mp3', 1, {
      onLoading: () => phases.push('loading'),
      onPlaying: (phase) => phases.push(`playing:${phase}`),
    })
    await until(() => primed.plays.some((snap) => snap.src === 'blob:deck-1'))
    expect(FakeAudio.instances).toHaveLength(1)
    expect(primed.plays.some((snap) => snap.src === 'blob:deck-1')).toBe(true)
    expect(phases[0]).toBe('loading')
    expect(phases).toContain('playing:normal')
    primed.onended?.()
    await expect(pending).resolves.toBe('ended')
  })

  it('NotAllowedError is blocked, not treated as already playing, and a later play on the same element still works', async () => {
    await putMedia('deck-1', 'haus.mp3', new Blob([Uint8Array.from([1])], { type: 'audio/mpeg' }))
    primeDeckAudio()
    const audio = FakeAudio.instances[0]!
    // FakeAudio rejects with a plain Error; force a NotAllowedError on the next play().
    const original = audio.play.bind(audio)
    audio.play = () => {
      audio.play = original
      const err = new Error('NotAllowedError')
      err.name = 'NotAllowedError'
      return Promise.reject(err)
    }
    await expect(playDeckAudio('deck-1', 'haus.mp3', 1)).resolves.toBe('blocked')

    const pending = playDeckAudio('deck-1', 'haus.mp3', 1)
    await until(() => audio.plays.some((snap) => snap.src.startsWith('blob:deck-')))
    audio.onended?.()
    await expect(pending).resolves.toBe('ended')
    expect(FakeAudio.instances).toHaveLength(1)
  })
})

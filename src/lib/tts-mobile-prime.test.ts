import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

class FakeAudio {
  static instances: FakeAudio[] = []
  src = ''
  preload = ''
  style = { cssText: '' }
  playsInline = false
  playCount = 0
  isConnected = true

  constructor() {
    FakeAudio.instances.push(this)
  }

  attrs: Record<string, string> = {}
  setAttribute(name: string, value: string) {
    this.attrs[name] = value
  }
  getAttribute(name: string) {
    return this.attrs[name] ?? null
  }
  play() {
    this.playCount += 1
    return Promise.resolve()
  }
  pause() {}
  load() {}
  remove() {
    this.isConnected = false
  }
  removeAttribute() {
    this.src = ''
  }
}

describe('primeMobileTtsAudio', () => {
  beforeEach(() => {
    FakeAudio.instances = []
    vi.stubGlobal(
      'Audio',
      class {
        constructor() {
          return new FakeAudio()
        }
      },
    )
    // ensureMobileAudio uses document.createElement('audio')
    const body = {
      children: [] as FakeAudio[],
      appendChild(el: FakeAudio) {
        this.children.push(el)
        return el
      },
      querySelectorAll(sel: string) {
        if (sel === 'audio') return this.children.filter((c) => c.isConnected)
        return []
      },
    }
    vi.stubGlobal('document', {
      body,
      createElement(tag: string) {
        if (tag === 'audio') return new FakeAudio()
        throw new Error(`unexpected ${tag}`)
      },
    })
  })

  afterEach(async () => {
    const { resetMobileTtsAudioPrime } = await import('./tts')
    resetMobileTtsAudioPrime()
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  it('attaches a document audio element and is safe to call twice', async () => {
    const { primeMobileTtsAudio } = await import('./tts')
    primeMobileTtsAudio()
    expect(FakeAudio.instances.length).toBe(1)
    expect(FakeAudio.instances[0]!.getAttribute('playsinline')).toBe('true')
    expect(FakeAudio.instances[0]!.playCount).toBe(1)
    primeMobileTtsAudio()
    expect(FakeAudio.instances.length).toBe(1)
    expect(FakeAudio.instances[0]!.playCount).toBe(1)
  })
})

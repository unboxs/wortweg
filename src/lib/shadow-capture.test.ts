import { describe, expect, it, vi } from 'vitest'
import {
  shouldResetShadowSession,
  stopRecognizer,
  stopRecorder,
  stopShadowCaptureNow,
  stopTracks,
  type RecogLike,
  type RecorderLike,
} from './shadow-capture'

function fakeRecog(abortImpl?: () => void): { recog: RecogLike; calls: string[] } {
  const calls: string[] = []
  const recog: RecogLike = {
    onresult: () => {},
    onerror: () => {},
    onend: () => {},
    abort: abortImpl ?? (() => calls.push('abort')),
    stop: () => calls.push('stop'),
  }
  return { recog, calls }
}

function fakeRecorder(state: string): {
  rec: RecorderLike
  stop: ReturnType<typeof vi.fn>
  tracks: Array<ReturnType<typeof vi.fn>>
} {
  const stop = vi.fn()
  const tracks = [vi.fn(), vi.fn()]
  const rec: RecorderLike = {
    state,
    stop,
    stream: { getTracks: () => tracks.map((s) => ({ stop: s })) },
  }
  return { rec, stop, tracks }
}

describe('stopRecognizer', () => {
  it('先清回调，再 abort 后 stop', () => {
    const { recog, calls } = fakeRecog()
    stopRecognizer(recog)
    expect(recog.onresult).toBeNull()
    expect(recog.onerror).toBeNull()
    expect(recog.onend).toBeNull()
    expect(calls).toEqual(['abort', 'stop'])
  })

  it('abort 抛错也吞掉，stop 仍执行', () => {
    const { recog, calls } = fakeRecog(() => {
      throw new Error('already stopped')
    })
    expect(() => stopRecognizer(recog)).not.toThrow()
    expect(calls).toEqual(['stop'])
  })

  it('空值安全', () => {
    expect(() => stopRecognizer(null)).not.toThrow()
    expect(() => stopRecognizer(undefined)).not.toThrow()
  })
})

describe('stopTracks', () => {
  it('停掉全部轨道', () => {
    const a = vi.fn()
    const b = vi.fn()
    stopTracks({ getTracks: () => [{ stop: a }, { stop: b }] })
    expect(a).toHaveBeenCalledTimes(1)
    expect(b).toHaveBeenCalledTimes(1)
  })

  it('单轨抛错不影响其余', () => {
    const bad = vi.fn(() => {
      throw new Error('closed')
    })
    const good = vi.fn()
    expect(() => stopTracks({ getTracks: () => [{ stop: bad }, { stop: good }] })).not.toThrow()
    expect(good).toHaveBeenCalledTimes(1)
  })

  it('空值安全', () => {
    expect(() => stopTracks(null)).not.toThrow()
    expect(() => stopTracks(undefined)).not.toThrow()
  })
})

describe('stopRecorder', () => {
  it('录音中先 stop，再停 rec.stream 与 extraStream 轨道', () => {
    const { rec, stop, tracks } = fakeRecorder('recording')
    const extra = vi.fn()
    stopRecorder(rec, { getTracks: () => [{ stop: extra }] })
    expect(stop).toHaveBeenCalledTimes(1)
    expect(tracks[0]).toHaveBeenCalledTimes(1)
    expect(tracks[1]).toHaveBeenCalledTimes(1)
    expect(extra).toHaveBeenCalledTimes(1)
  })

  it('已 inactive 不再 stop，但轨道仍停', () => {
    const { rec, stop, tracks } = fakeRecorder('inactive')
    const extra = vi.fn()
    stopRecorder(rec, { getTracks: () => [{ stop: extra }] })
    expect(stop).not.toHaveBeenCalled()
    expect(tracks[0]).toHaveBeenCalledTimes(1)
    expect(extra).toHaveBeenCalledTimes(1)
  })

  it('stop 抛错也吞掉，轨道仍停', () => {
    const track = vi.fn()
    const rec: RecorderLike = {
      state: 'recording',
      stop: () => {
        throw new Error('already stopped')
      },
      stream: { getTracks: () => [{ stop: track }] },
    }
    expect(() => stopRecorder(rec)).not.toThrow()
    expect(track).toHaveBeenCalledTimes(1)
  })

  it('空值安全', () => {
    expect(() => stopRecorder(null)).not.toThrow()
    expect(() => stopRecorder(undefined, null)).not.toThrow()
  })
})

describe('shouldResetShadowSession', () => {
  it('卡片标识变化即重置（同德语不同卡片）', () => {
    expect(shouldResetShadowSession('card-1:der Abend', 'card-2:der Abend')).toBe(true)
  })

  it('键不变不重置', () => {
    expect(shouldResetShadowSession('card-1:der Abend', 'card-1:der Abend')).toBe(false)
  })

  it('首次进入（空键）视为重置', () => {
    expect(shouldResetShadowSession('', 'card-1:der Abend')).toBe(true)
  })
})

describe('stopShadowCaptureNow', () => {
  it('关闭弹层时立刻 abort 识别器并停掉轨道，不等 onend', () => {
    let onendCalled = false
    const recog: RecogLike = {
      onresult: () => {},
      onerror: () => {},
      onend: () => {
        onendCalled = true
      },
      abort: vi.fn(),
      stop: vi.fn(),
    }
    recog.abort = vi.fn(() => {
      if (typeof recog.onend === 'function') (recog.onend as () => void)()
    })
    const track = vi.fn()
    const result = stopShadowCaptureNow({
      recog,
      recorder: { state: 'recording', stop: vi.fn(), stream: { getTracks: () => [{ stop: track }] } },
      stream: { getTracks: () => [{ stop: track }] },
    })
    expect(result.waitedForOnEnd).toBe(false)
    expect(recog.abort).toHaveBeenCalledTimes(1)
    expect(recog.onend).toBeNull()
    expect(onendCalled).toBe(false)
    expect(track).toHaveBeenCalled()
  })
})

import { describe, expect, it, vi } from 'vitest'
import { stopRecognizer, stopShadowCaptureNow, type RecogLike } from './shadow-capture'
import { bindShadowRecognition, recognitionIsFinal, recognitionTranscript, type RecogEventResults } from './shadow-recog'

function emitResult(recog: RecogLike, ev: RecogEventResults) {
  const handler = recog.onresult as ((event: RecogEventResults) => void) | null
  handler?.(ev)
}

function fakeRecog(): RecogLike & { started: number } {
  const recog: RecogLike & { started: number } = {
    started: 0,
    onresult: null,
    onerror: null,
    onend: null,
    start: () => {
      recog.started += 1
    },
    abort: vi.fn(),
    stop: vi.fn(),
  }
  return recog
}

describe('跟读第二次识别仍要反馈', () => {
  it('第一次和第二次 onresult 都会写出听到的内容并做比对', () => {
    const firstRecog = fakeRecog()
    const firstHeard: Array<{ phase: string; heard: string }> = []
    const first = bindShadowRecognition({
      recog: firstRecog,
      isCurrent: () => true,
      target: 'Haus!',
      onSettle: (phase, heard) => firstHeard.push({ phase, heard }),
    })
    expect(first.start()).toBe('started')
    emitResult(firstRecog, { results: [[{ transcript: 'haus' }]] })
    expect(firstHeard).toEqual([{ phase: 'match', heard: 'haus' }])
    expect(first.finished()).toBe(true)

    // 结束后不要 abort，避免把下一次识别弄死。
    stopRecognizer(firstRecog, { running: false })
    expect(firstRecog.abort).not.toHaveBeenCalled()

    const secondRecog = fakeRecog()
    const secondHeard: Array<{ phase: string; heard: string }> = []
    const second = bindShadowRecognition({
      recog: secondRecog,
      isCurrent: () => true,
      target: 'Haus!',
      onSettle: (phase, heard) => secondHeard.push({ phase, heard }),
    })
    expect(second.start()).toBe('started')
    expect(secondRecog.started).toBe(1)
    expect(secondRecog.onresult).toBeTypeOf('function')
    expect(secondRecog.onend).toBeTypeOf('function')
    emitResult(secondRecog, { results: [[{ transcript: 'Guten Tag' }]] })
    expect(secondHeard).toEqual([{ phase: 'mismatch', heard: 'Guten Tag' }])
  })

  it('关弹层并 abort 之后，下一次要用新的识别器重新绑定回调', () => {
    const first = fakeRecog()
    bindShadowRecognition({
      recog: first,
      isCurrent: () => true,
      target: 'Zug',
      onSettle: () => {},
    }).start()
    const close = stopShadowCaptureNow({ recog: first, recorder: null, stream: null })
    expect(close.waitedForOnEnd).toBe(false)
    expect(first.abort).toHaveBeenCalled()
    expect(first.onresult).toBeNull()

    const next = fakeRecog()
    const heard: string[] = []
    bindShadowRecognition({
      recog: next,
      isCurrent: () => true,
      target: 'Zug',
      onSettle: (_phase, text) => heard.push(text),
    }).start()
    expect(next).not.toBe(first)
    expect(next.onresult).toBeTypeOf('function')
    emitResult(next, { results: [[{ transcript: 'zug' }]] })
    expect(heard).toEqual(['zug'])
  })

  it('关弹层后再打开，同样能写出转写', () => {
    const afterReopen = fakeRecog()
    const heard: string[] = []
    bindShadowRecognition({
      recog: afterReopen,
      isCurrent: () => true,
      target: '„Guten Tag!“',
      onSettle: (_phase, text) => heard.push(text),
    }).start()
    emitResult(afterReopen, { results: [[{ transcript: 'guten tag' }]] })
    expect(heard).toEqual(['guten tag'])
  })

  it('recognitionTranscript 用最后一段，没有 isFinal 也当成最终结果', () => {
    expect(recognitionTranscript({ results: [[{ transcript: 'one' }], [{ transcript: ' two ' }]] })).toBe('two')
    expect(recognitionIsFinal({ results: [Object.assign([{ transcript: 'x' }], { isFinal: false })] })).toBe(false)
    expect(recognitionIsFinal({ results: [[{ transcript: 'x' }]] })).toBe(true)
  })
})

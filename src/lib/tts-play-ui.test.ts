import { describe, expect, it } from 'vitest'
import { capsuleChrome } from './teach-playback-ui'
import { isSlowPlaybackRate, reduceTtsPlayUi, speechPhaseForPass } from './tts-play-ui'

describe('non-Anki / bank TTS play state', () => {
  it('慢速真正开声后才点亮慢速胶囊，结束或失败就熄灭', () => {
    const slowRate = 0.6
    expect(isSlowPlaybackRate(0.6, slowRate)).toBe(true)
    expect(isSlowPlaybackRate(0.6, 0.6)).toBe(true)
    expect(isSlowPlaybackRate(1, slowRate)).toBe(false)

    const loading = reduceTtsPlayUi({ mode: 'idle', phase: 'none' }, { type: 'loading', phase: 'slow' })
    expect(capsuleChrome(loading, 'slow', '慢速朗读').badge).toBe(true)
    expect(capsuleChrome(loading, 'slow', '慢速朗读').glow).toBe(false)
    expect(capsuleChrome(loading, 'normal', '常速朗读').glow).toBe(false)

    const playing = reduceTtsPlayUi(loading, { type: 'playing', phase: 'slow' })
    expect(capsuleChrome(playing, 'slow', '慢速朗读').glow).toBe(true)
    expect(capsuleChrome(playing, 'slow', '慢速朗读').badge).toBe(false)
    expect(capsuleChrome(playing, 'normal', '常速朗读').glow).toBe(false)

    expect(reduceTtsPlayUi(playing, { type: 'ended' }).mode).toBe('idle')
    expect(reduceTtsPlayUi(playing, { type: 'stopped' }).mode).toBe('idle')
    expect(reduceTtsPlayUi(playing, { type: 'failed' }).mode).toBe('idle')
  })

  it('常速同样：开声才发光，结束熄灭', () => {
    const playing = reduceTtsPlayUi({ mode: 'idle', phase: 'none' }, { type: 'playing', phase: 'normal' })
    expect(capsuleChrome(playing, 'normal', '常速朗读').glow).toBe(true)
    expect(capsuleChrome(playing, 'slow', '慢速朗读').glow).toBe(false)
    expect(reduceTtsPlayUi(playing, { type: 'ended' }).mode).toBe('idle')
  })

  it('自动朗读先常速再慢速，两遍分别点亮对应胶囊', () => {
    expect(speechPhaseForPass({ entryPhase: 'normal', pass: 'normal' })).toBe('normal')
    expect(speechPhaseForPass({ entryPhase: 'normal', pass: 'slow' })).toBe('slow')
    expect(speechPhaseForPass({ entryPhase: 'slow', pass: 'normal' })).toBe('slow')

    const first = reduceTtsPlayUi({ mode: 'idle', phase: 'none' }, { type: 'playing', phase: 'normal' })
    expect(capsuleChrome(first, 'normal', '常速').glow).toBe(true)
    expect(capsuleChrome(first, 'slow', '慢速').glow).toBe(false)
    const second = reduceTtsPlayUi(first, { type: 'playing', phase: speechPhaseForPass({ entryPhase: 'normal', pass: 'slow' }) })
    expect(capsuleChrome(second, 'normal', '常速').glow).toBe(false)
    expect(capsuleChrome(second, 'slow', '慢速').glow).toBe(true)
  })
})

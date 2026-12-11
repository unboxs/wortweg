import { describe, expect, it } from 'vitest'
import { cloudFailureText, initialShadowPhaseForEngine, phaseAfterTranscript, shadowPanel } from './shadow-session'

describe('shadow engine phases', () => {
  it('local keeps the current behavior', () => {
    expect(initialShadowPhaseForEngine('local', true, true)).toBe('ready')
    expect(initialShadowPhaseForEngine('local', false, true)).toBe('unsupported')
    expect(initialShadowPhaseForEngine('local', false, false)).toBe('unavailable')
  })

  it('cloud needs recording, not browser recognition', () => {
    expect(initialShadowPhaseForEngine('cloud', false, true)).toBe('ready')
    expect(initialShadowPhaseForEngine('cloud', true, false)).toBe('unavailable')
  })

  it('cloud ready text says the recording is uploaded', () => {
    const cloud = shadowPanel('ready', { engine: 'cloud' })
    expect(cloud.message).toContain('云端')
    expect(cloud.message).not.toContain('不会上传')
    const local = shadowPanel('ready', { engine: 'local' })
    expect(local.message).toContain('不会上传')
  })

  it('cloud results reuse the same comparison and display', () => {
    expect(phaseAfterTranscript('Hallo', 'hallo')).toBe('match')
    expect(phaseAfterTranscript('Hallo', 'tschüss')).toBe('mismatch')
    const panel = shadowPanel('match', { heard: 'Hallo', engine: 'cloud' })
    expect(panel.heardLine).toBe('系统听成了：Hallo')
    expect(panel.heardNote).toContain('云端')
  })

  it('cloud failures explain the reason in chinese and offer local', () => {
    const panel = shadowPanel('cloudFailed', { cloudCode: 'quota' })
    expect(panel.message).toBe(cloudFailureText('quota'))
    expect(panel.message).toContain('本地识别')
    expect(shadowPanel('cloudFailed', {}).message).toBe(cloudFailureText('error'))
    expect(cloudFailureText('unavailable')).toContain('Workers AI')
  })
})

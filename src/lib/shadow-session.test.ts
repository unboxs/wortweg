import { describe, expect, it } from 'vitest'
import {
  SHADOW_RECOG_LANG,
  SHADOW_RECORD_MS,
  applyRecognitionConfig,
  captureRoute,
  classifyRecogError,
  phaseForMediaError,
  formatHeard,
  initialShadowPhase,
  isShadowDialogOpen,
  phaseAfterTranscript,
  setShadowDialogOpen,
  shadowPanel,
  type ShadowPhase,
} from './shadow-session'

describe('跟读识别语言保持 de-DE', () => {
  it('配置本身是 de-DE，并写进识别器', () => {
    expect(SHADOW_RECOG_LANG).toBe('de-DE')
    const recog = {
      lang: 'zh-CN',
      interimResults: true,
      continuous: true,
      maxAlternatives: 5,
    }
    applyRecognitionConfig(recog)
    expect(recog).toEqual({
      lang: 'de-DE',
      interimResults: false,
      continuous: false,
      maxAlternatives: 1,
    })
  })
})

describe('跟读弹层', () => {
  it('打开时是提示，麦克风还没开', () => {
    expect(initialShadowPhase(true, true)).toBe('ready')
    expect(initialShadowPhase(true, false)).toBe('ready')
    const ready = shadowPanel('ready')
    expect(ready.listening).toBe(false)
    expect(ready.primary).toBe('listen')
    expect(ready.primaryLabel).toBe('开始聆听')
    expect(ready.heardLine).toBeNull()
    expect(ready.showReplay).toBe(true)
    expect(ready.hints.join(' ')).toMatch(/系统听成了/)
    expect(ready.hints.join(' ')).toMatch(/听不准/)
    expect(ready.hints.join(' ')).toMatch(/不会因此翻到下一词/)
    expect(ready.message).toMatch(/不会上传/)
  })

  it('没有识别能力时，一打开就说明限制', () => {
    expect(initialShadowPhase(false, true)).toBe('unsupported')
    expect(initialShadowPhase(false, false)).toBe('unavailable')
    expect(shadowPanel('unsupported', { canRecord: true }).primary).toBe('record')
    expect(shadowPanel('unsupported', { canRecord: false }).primary).toBe('done')
    expect(shadowPanel('unsupported').message).toMatch(/系统听成了/)
    expect(shadowPanel('unavailable').message).toMatch(/不能采集|没法聆听/)
    expect(shadowPanel('unavailable').heardLine).toBeNull()
  })

  it('有转写就写「系统听成了：…」，接近和偏离都显示', () => {
    expect(formatHeard('Zug')).toBe('系统听成了：Zug')
    expect(formatHeard('  Zug  ')).toBe('系统听成了：Zug')
    expect(formatHeard('   ')).toBeNull()
    expect(formatHeard(undefined)).toBeNull()

    const match = shadowPanel('match', { heard: 'Zug' })
    const miss = shadowPanel('mismatch', { heard: 'Zug' })
    expect(match.heardLine).toBe('系统听成了：Zug')
    expect(miss.heardLine).toBe('系统听成了：Zug')
    expect(match.heardNote).toBe('浏览器听到的，不一定准')
    expect(miss.heardNote).toBe('浏览器听到的，不一定准')
    expect(match.primary).toBe('retry')
    expect(miss.primary).toBe('retry')
    expect(match.title).toMatch(/比较接近/)
    expect(miss.title).toMatch(/没关系/)
    expect(miss.message).toMatch(/不代表你读错了/)
    expect(shadowPanel('match').heardLine).toBeNull()
    expect(shadowPanel('mismatch', { heard: '  ' }).heardLine).toBeNull()
  })

  it('没有转写的状态不编造系统听成了什么', () => {
    const quiet: ShadowPhase[] = ['ready', 'listening', 'recording', 'empty', 'unclear', 'denied', 'unsupported', 'recorded', 'unavailable', 'self']
    for (const phase of quiet) {
      const view = shadowPanel(phase, { heard: 'Zug', canRecord: true, canRecognize: true })
      expect(view.heardLine).toBeNull()
      expect(view.heardNote).toBeNull()
    }
    expect(shadowPanel('match').heardNote).toBeNull()
  })

  it('沿用宽松比对，不另做打分', () => {
    expect(phaseAfterTranscript('der Zug', 'Zug')).toBe('match')
    expect(phaseAfterTranscript('der Punkt', 'Punkt')).toBe('match')
    expect(phaseAfterTranscript('der Zug', 'Banane')).toBe('mismatch')
    expect(phaseAfterTranscript('der Zug', '   ')).toBe('empty')
  })

  it('比较忽略大小写，弹层仍照浏览器的大小写显示', () => {
    expect(phaseAfterTranscript('Zug', 'zug')).toBe('match')
    expect(phaseAfterTranscript('Zug', 'ZUG')).toBe('match')
    expect(phaseAfterTranscript('Zug', 'Bahn')).toBe('mismatch')
    expect(formatHeard('zug')).toBe('系统听成了：zug')
    expect(formatHeard('ZUG')).toBe('系统听成了：ZUG')
    expect(shadowPanel('match', { heard: 'zug' }).heardLine).toBe('系统听成了：zug')
  })

  it('权限、没说话、中断和主动停下都有退路', () => {
    expect(classifyRecogError('not-allowed')).toBe('denied')
    expect(classifyRecogError('service-not-allowed')).toBe('denied')
    expect(classifyRecogError('no-speech')).toBe('empty')
    expect(classifyRecogError('aborted')).toBe('aborted')
    expect(classifyRecogError('network')).toBe('unclear')
    expect(phaseForMediaError('NotAllowedError')).toBe('denied')
    expect(phaseForMediaError('SecurityError')).toBe('denied')
    expect(phaseForMediaError('NotFoundError')).toBe('unavailable')

    expect(shadowPanel('denied').primary).toBe('retry')
    expect(shadowPanel('denied').message).toMatch(/麦克风/)
    expect(shadowPanel('empty').primary).toBe('retry')
    expect(shadowPanel('unclear').primary).toBe('retry')
    expect(shadowPanel('listening').listening).toBe(true)
    expect(shadowPanel('listening').title).toBe('正在听你说')
    expect(shadowPanel('listening').primary).toBe('stop')
    expect(shadowPanel('recording').listening).toBe(true)
    expect(shadowPanel('recording').showReplay).toBe(false)
  })

  it('不能识别时可以录音回放，并说明没有转写', () => {
    const recorded = shadowPanel('recorded')
    expect(recorded.showAudio).toBe(true)
    expect(recorded.heardLine).toBeNull()
    expect(recorded.message).toMatch(/没有「系统听成了」/)
    expect(recorded.primary).toBe('record')
    expect(recorded.message).toMatch(/不会上传|只留在这台设备/)
    expect(SHADOW_RECORD_MS).toBeGreaterThanOrEqual(2000)
    expect(SHADOW_RECORD_MS).toBeLessThanOrEqual(5000)
  })

  it('再试一次按设备能力走，不假装能识别', () => {
    expect(captureRoute(true, true)).toBe('recognize')
    expect(captureRoute(true, false)).toBe('recognize')
    expect(captureRoute(false, true)).toBe('record')
    expect(captureRoute(false, false)).toBe('unavailable')
  })

  it('自己读完之后仍可以重试，没有采集能力时不给空按钮', () => {
    expect(shadowPanel('self', { canRecognize: true }).primary).toBe('retry')
    expect(shadowPanel('self', { canRecognize: false, canRecord: true }).primary).toBe('record')
    expect(shadowPanel('self', { canRecognize: false, canRecord: false }).primary).toBeNull()
    expect(shadowPanel('self').showReplay).toBe(true)
  })

  it('弹层打开时挡住学习页的翻页快捷键', () => {
    expect(isShadowDialogOpen()).toBe(false)
    setShadowDialogOpen(true)
    expect(isShadowDialogOpen()).toBe(true)
    setShadowDialogOpen(false)
    expect(isShadowDialogOpen()).toBe(false)
  })

  it('语气是提示和反馈，不是判失败', () => {
    const phases: ShadowPhase[] = [
      'ready',
      'listening',
      'recording',
      'match',
      'mismatch',
      'empty',
      'unclear',
      'denied',
      'unsupported',
      'recorded',
      'unavailable',
      'self',
    ]
    for (const phase of phases) {
      const view = shadowPanel(phase, { heard: 'Zug', canRecord: true, canRecognize: true })
      const text = `${view.title}\n${view.message}\n${view.hints.join('\n')}`
      expect(text).not.toMatch(/失败|不及格|答错/)
      expect(view.title).not.toMatch(/^不对/)
    }
  })
})

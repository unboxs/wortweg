import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { playCorrectSound, playSound, playWrongSound, toneSpec } from './sound-fx'

describe('sound-fx 答题音效', () => {
  it('correct 为上行双音、wrong 为低频回落，时长与音量克制', () => {
    const correct = toneSpec('correct')
    expect(correct.length).toBeGreaterThanOrEqual(2)
    expect(correct[1].freq).toBeGreaterThan(correct[0].freq)
    const wrong = toneSpec('wrong')
    expect(wrong[1].freq).toBeLessThan(wrong[0].freq)
    for (const t of [...correct, ...wrong]) {
      expect(t.durationSec).toBeLessThanOrEqual(0.25)
      expect(t.gain).toBeLessThanOrEqual(0.2)
      expect(t.freq).toBeGreaterThan(50)
    }
  })

  it('无 AudioContext 环境下播放不抛错', () => {
    expect(() => playSound('correct')).not.toThrow()
    expect(() => playCorrectSound()).not.toThrow()
    expect(() => playWrongSound()).not.toThrow()
  })

  it('背单词面板在 succeed/markWrong/连线处按设置播音效', () => {
    const src = readFileSync(
      fileURLToPath(new URL('../components/BankVocabPanel.tsx', import.meta.url)),
      'utf8',
    )
    expect(src).toContain('playCorrectSound()')
    expect(src).toContain('playWrongSound()')
    expect(src).toContain("settings.soundFx !== false")
  })

  it('音效延时错开朗读：对延 300ms、错延 650ms', () => {
    const src = readFileSync(
      fileURLToPath(new URL('../components/BankVocabPanel.tsx', import.meta.url)),
      'utf8',
    )
    expect(src).toContain('playCorrectSound(300)')
    expect(src).toContain('playWrongSound(650)')
    expect(() => playSound('wrong', 650)).not.toThrow()
  })

  it('全屏红绿闪光 + 连对鼓励药丸已接入测试视图', () => {
    const panel = readFileSync(
      fileURLToPath(new URL('../components/BankVocabPanel.tsx', import.meta.url)),
      'utf8',
    )
    expect(panel).toContain('fx-overlay')
    expect(panel).toContain('fx-streak-pill')
    expect(panel).toContain('连对 x{streak}')
    expect(panel).toContain('function streakCheer')
    expect(panel).toContain('role="progressbar"')
    expect(panel).not.toContain('fx-streak-pill fixed')
    const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8')
    expect(css).toContain('@keyframes fx-flash-kf')
    expect(css).toContain('.fx-correct')
    expect(css).toContain('.fx-wrong')
    expect(css).toContain('prefers-reduced-motion')
  })
})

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
})

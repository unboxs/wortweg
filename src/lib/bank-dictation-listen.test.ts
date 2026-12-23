import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { BankCategory } from '../types'
import { buildTestStepsForWords } from './bank-vocab-learn'
import { buildBankRound, type BankWordRef } from './bank-vocab-round'

function makeWord(german: string, zh: string): BankWordRef {
  return { key: `d::${german}`, categoryId: 'd', german, zh }
}

describe('背单词听写：听音拼词 → 选意思', () => {
  it('buildTestStepsForWords 的 dictation 步带四选一中文选项且含正确答案', () => {
    const words = [
      makeWord('Apfel', '苹果'),
      makeWord('Brot', '面包'),
      makeWord('Milch', '牛奶'),
      makeWord('Käse', '奶酪'),
    ]
    const steps = buildTestStepsForWords(words, () => 0.3)
    const dicts = steps.filter((s) => s.kind === 'dictation')
    expect(dicts).toHaveLength(4)
    for (const s of dicts) {
      if (s.kind !== 'dictation') continue
      expect(s.answerZh).toBe(s.word.zh)
      expect(s.answerDe).toBe(s.word.german)
      expect(s.speakText).toBe(s.word.german)
      expect(s.optionsZh).toContain(s.word.zh)
      expect(new Set(s.optionsZh).size).toBe(s.optionsZh.length)
      expect(s.optionsZh.length).toBeGreaterThanOrEqual(1)
      expect(s.optionsZh.length).toBeLessThanOrEqual(4)
    }
    // 4 个词时干扰项池足够，每步应有满 4 个选项
    for (const s of dicts) {
      if (s.kind === 'dictation') expect(s.optionsZh).toHaveLength(4)
    }
  })

  it('buildBankRound 的 dictation 步同样带选意思选项', () => {
    const cat: BankCategory = {
      id: 'demo',
      name: '演示',
      nameDe: 'Demo',
      entries: Array.from({ length: 8 }, (_, i) => ({ german: `Wort${i}`, zh: `词${i}` })),
    }
    const plan = buildBankRound(cat, new Set(), 8, () => 0.42)
    const dicts = plan!.steps.filter((s) => s.kind === 'dictation')
    expect(dicts.length).toBeGreaterThan(0)
    for (const s of dicts) {
      if (s.kind !== 'dictation') continue
      expect(s.optionsZh).toContain(s.answerZh)
      expect(s.answerZh).toBe(s.word.zh)
    }
  })

  it('面板源码：单屏听写（进入即播音、拼写与选意思同卡、两项都对才过）', () => {
    const src = readFileSync(
      fileURLToPath(new URL('../components/BankVocabPanel.tsx', import.meta.url)),
      'utf8',
    )
    // 进入听写步自动播放发音
    expect(src).toContain("if (step.kind === 'dictation' && step.optionsZh.length > 0) play(step.speakText)")
    // 单屏：不再有分两段的阶段状态
    expect(src).not.toContain('dictStage')
    expect(src).not.toContain('听写 · 拼单词')
    expect(src).not.toContain('听写 · 选意思')
    // 拼写正确且选对意思才算解出
    expect(src).toContain('const dictationSolved')
    expect(src).toContain('nextChosen === step.answerZh')
    // 两项都对才 succeed
    expect(src).toContain('if (dictationSolved(typed, zh)) succeed()')
    // 半途提示引导补齐另一半
    expect(src).toContain('拼写正确 · 按 1–4 或点选意思')
    expect(src).toContain('意思选对了 · 把单词拼完整')
  })

  it('键盘流：拼对失焦让数字键选意思，输入框内数字键也直达选项', () => {
    const src = readFileSync(
      fileURLToPath(new URL('../components/BankVocabPanel.tsx', import.meta.url)),
      'utf8',
    )
    // 拼对且意思未选 → 失焦
    expect(src).toContain('else if (step.optionsZh.length > 0 && typedAnswerMatches(value, step.answerDe)) inputRef.current?.blur()')
    // Enter 拼对但意思未选 → 同样失焦
    expect(src).toContain('else if (step.optionsZh.length > 0) inputRef.current?.blur()')
    // 输入框聚焦时按 1–4 也直接选意思（还不会拼、或先选中文）
    expect(src).toContain('/^[1-4]$/.test(e.key)')
    expect(src).toContain('chooseMc(opt)')
    // 先选对中文 → 焦点回到拼写框继续打完
    expect(src).toContain('else if (!typedAnswerMatches(typed, step.answerDe)) inputRef.current?.focus()')
  })
})

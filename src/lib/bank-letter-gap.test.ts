import { describe, expect, it } from 'vitest'
import { buildLetterGapSteps, isPhraseGerman } from './bank-letter-gap'
import type { BankWordRef } from './bank-vocab-round'

function makeWord(german: string, zh = '意思'): BankWordRef {
  return {
    key: `key-${german}`,
    categoryId: 'cat-1',
    german,
    zh,
  }
}

describe('buildLetterGapSteps', () => {
  it('builds one letter gap per character for a single-token word', () => {
    const steps = buildLetterGapSteps([makeWord('jetzt', '现在')])
    expect(steps).toHaveLength(5)
    expect(steps.map((s) => s.display)).toEqual([
      '_etzt',
      'j_tzt',
      'je_zt',
      'jet_t',
      'jetz_',
    ])
    expect(steps.map((s) => s.answer)).toEqual(['j', 'e', 't', 'z', 't'])
    expect(steps.map((s) => s.gapIndex)).toEqual([0, 1, 2, 3, 4])
    for (const step of steps) {
      expect(step.kind).toBe('letter-gap')
      expect(step.mode).toBe('letter')
      expect(step.speakText).toBe('jetzt')
      expect(step.hint).toBe('现在')
      expect(step.word.german).toBe('jetzt')
    }
  })

  it('builds one word gap per token for a phrase', () => {
    const steps = buildLetterGapSteps([makeWord('Guten Morgen', '早上好')])
    expect(steps).toHaveLength(2)
    expect(steps.map((s) => s.display)).toEqual(['____ Morgen', 'Guten ____'])
    expect(steps.map((s) => s.answer)).toEqual(['Guten', 'Morgen'])
    expect(steps.map((s) => s.gapIndex)).toEqual([0, 1])
    for (const step of steps) {
      expect(step.mode).toBe('word')
      expect(step.speakText).toBe('Guten Morgen')
      expect(step.hint).toBe('早上好')
    }
  })

  it('emits no steps for empty or whitespace-only german', () => {
    expect(buildLetterGapSteps([makeWord('')])).toEqual([])
    expect(buildLetterGapSteps([makeWord('   ')])).toEqual([])
    expect(buildLetterGapSteps([makeWord(' \t \n ')])).toEqual([])
  })

  it('preserves input word order across multiple words', () => {
    const steps = buildLetterGapSteps([
      makeWord('jetzt', '现在'),
      makeWord('für', '为了'),
    ])
    expect(steps).toHaveLength(8)
    const jetztAnswers = steps
      .filter((s) => s.word.german === 'jetzt')
      .map((s) => s.answer)
    const fuerAnswers = steps
      .filter((s) => s.word.german === 'für')
      .map((s) => s.answer)
    expect(jetztAnswers).toEqual(['j', 'e', 't', 'z', 't'])
    expect(fuerAnswers).toEqual(['f', 'ü', 'r'])
    // All gaps for the first word come before any gap for the second word.
    const firstFuerIndex = steps.findIndex((s) => s.word.german === 'für')
    expect(firstFuerIndex).toBe(5)
    expect(
      steps.slice(0, firstFuerIndex).every((s) => s.word.german === 'jetzt'),
    ).toBe(true)
    expect(
      steps.slice(firstFuerIndex).every((s) => s.word.german === 'für'),
    ).toBe(true)
  })

  it('handles umlauts as single characters', () => {
    const steps = buildLetterGapSteps([makeWord('für', '为了')])
    expect(steps).toHaveLength(3)
    expect(steps.map((s) => s.display)).toEqual(['_ür', 'f_r', 'fü_'])
    expect(steps.map((s) => s.answer)).toEqual(['f', 'ü', 'r'])
    expect(steps.every((s) => s.mode === 'letter')).toBe(true)
  })
})

describe('isPhraseGerman', () => {
  it('detects phrases vs single tokens', () => {
    expect(isPhraseGerman('Guten Morgen')).toBe(true)
    expect(isPhraseGerman('  Guten   Morgen  ')).toBe(true)
    expect(isPhraseGerman('jetzt')).toBe(false)
    expect(isPhraseGerman('für')).toBe(false)
    expect(isPhraseGerman('')).toBe(false)
  })
})

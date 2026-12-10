import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { bankLearnedKey } from './bank-learned'
import { buildLetterGapSteps } from './bank-letter-gap'
import { buildPostLearnSteps, buildTestStepsForWords } from './bank-vocab-learn'
import { keysLearnedFromStep, type BankWordRef } from './bank-vocab-round'

function ref(german: string, zh: string): BankWordRef {
  return {
    key: bankLearnedKey('com37', german),
    categoryId: 'com37',
    german,
    zh,
  }
}

const jetzt = ref('jetzt', '现在')
const pool = [jetzt, ref('Haus', '房子')]

describe('COM-37 letter-gap wiring', () => {
  it('buildPostLearnSteps puts letter-gap reinforcement before rotating tests', () => {
    const steps = buildPostLearnSteps(pool, [jetzt], () => 0)
    const gapSteps = steps.slice(0, 5)
    expect(gapSteps.every((s) => s.kind === 'letter-gap')).toBe(true)
    expect(gapSteps.map((s) => (s.kind === 'letter-gap' ? s.display : ''))).toEqual([
      '_etzt',
      'j_tzt',
      'je_zt',
      'jet_t',
      'jetz_',
    ])
    expect(steps.length).toBeGreaterThan(5)
    expect(steps.slice(5).every((s) => s.kind !== 'letter-gap')).toBe(true)
  })

  it('buildPostLearnSteps with no unknown words matches buildTestStepsForWords', () => {
    const a = buildPostLearnSteps(pool, [], () => 0)
    const b = buildTestStepsForWords(pool, () => 0)
    expect(a).toEqual(b)
  })

  it('keysLearnedFromStep returns no keys for letter-gap even when correct', () => {
    const step = buildLetterGapSteps([jetzt])[0]!
    expect(step.kind).toBe('letter-gap')
    expect(keysLearnedFromStep(step, true)).toEqual([])
  })

  it('BankVocabPanel no longer shows the answer-leak banner', () => {
    const src = readFileSync('src/components/BankVocabPanel.tsx', 'utf8')
    expect(src).not.toContain('本轮学习后还不会')
  })
})

import { describe, expect, it } from 'vitest'
import type { BankCategory } from '../types'
import { bankLearnedKey } from './bank-learned'
import { buildBankRound, keysLearnedFromStep, pickRoundWords } from './bank-vocab-round'

const cat: BankCategory = {
  id: 'demo',
  name: '演示',
  nameDe: 'Demo',
  entries: Array.from({ length: 12 }, (_, i) => ({
    german: `Wort${i}`,
    zh: `词${i}`,
    example: i % 2 === 0 ? `Ich sehe Wort${i}.` : undefined,
  })),
}

const rng = () => 0.42

describe('bank-vocab-round', () => {
  it('prefers unseen words then falls back to review', () => {
    const learned = new Set([bankLearnedKey('demo', 'Wort0'), bankLearnedKey('demo', 'Wort1')])
    const { words, reviewMode } = pickRoundWords(cat, learned, 10, rng)
    expect(words).toHaveLength(10)
    expect(reviewMode).toBe(false)
    expect(words.filter((w) => learned.has(w.key)).length).toBeLessThanOrEqual(2)

    const allLearned = new Set(cat.entries.map((e) => bankLearnedKey('demo', e.german)))
    const review = pickRoundWords(cat, allLearned, 10, rng)
    expect(review.reviewMode).toBe(true)
    expect(review.words.length).toBe(10)
  })

  it('builds mixed steps including match + rotating drills', () => {
    const plan = buildBankRound(cat, new Set(), 10, rng)
    expect(plan).not.toBeNull()
    expect(plan!.words).toHaveLength(10)
    expect(plan!.steps.some((s) => s.kind === 'match')).toBe(true)
    expect(plan!.steps.some((s) => s.kind === 'translate-mc')).toBe(true)
    expect(plan!.steps.some((s) => s.kind === 'dictation')).toBe(true)
    expect(plan!.steps.some((s) => s.kind === 'cloze' || s.kind === 'translate-write')).toBe(true)
    const match = plan!.steps.find((s) => s.kind === 'match')
    if (match && match.kind === 'match') {
      expect(keysLearnedFromStep(match, true).length).toBe(match.words.length)
      expect(keysLearnedFromStep(match, false)).toEqual([])
    }
  })
})

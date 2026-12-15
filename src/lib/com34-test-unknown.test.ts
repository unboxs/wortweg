import { describe, expect, it } from 'vitest'
import {
  BANK_LEARNED_STORAGE_KEY,
  loadBankLearned,
  markBankLearned,
  unmarkBankLearned,
} from './bank-learned'
import { keysToMarkLearnedOnCorrect, splitMatchWords } from './bank-test-unknown'
import type { BankMatchStep, BankTranslateMcStep, BankWordRef } from './bank-vocab-round'

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

function memStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial))
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => {
      map.set(k, v)
    },
    raw: map,
  }
}

function makeWord(cat: string, german: string, zh: string): BankWordRef {
  return { key: `${cat}::${german}`, categoryId: cat, german, zh }
}

describe('COM-34: test-unknown words must not stay in learned set', () => {
  it('(a) unmarkBankLearned removes keys and persists', () => {
    const s = memStorage()
    markBankLearned(['a1::Hallo', 'a1::Tschüss'], s)
    expect(loadBankLearned(s).has('a1::Hallo')).toBe(true)
    const next = unmarkBankLearned('a1::Hallo', s)
    expect(next.has('a1::Hallo')).toBe(false)
    expect(next.has('a1::Tschüss')).toBe(true)
    expect(loadBankLearned(s).has('a1::Hallo')).toBe(false)
    expect(s.raw.get(BANK_LEARNED_STORAGE_KEY)).not.toContain('Hallo')
    expect(s.raw.get(BANK_LEARNED_STORAGE_KEY)).toContain('Tschüss')
  })

  it('(b) test-unknown: unmark removes from wortweg-bank-learned-v1', () => {
    const s = memStorage()
    markBankLearned(['a1::Hallo', 'a1::Tschüss'], s)
    expect(s.raw.get(BANK_LEARNED_STORAGE_KEY)).toContain('Hallo')
    // Simulate recordTestUnknownBatch storage effect
    unmarkBankLearned(['a1::Hallo'], s)
    expect(s.raw.get(BANK_LEARNED_STORAGE_KEY)).not.toContain('Hallo')
    expect(s.raw.get(BANK_LEARNED_STORAGE_KEY)).toContain('Tschüss')
  })

  it('(c) later correct answer in same round does not write back failed key', () => {
    const s = memStorage()
    markBankLearned(['a1::Hallo', 'a1::Tschüss'], s)
    const failed = new Set<string>(['a1::Hallo'])
    // Hallo fails (wrong-then-continue) → removed from storage
    unmarkBankLearned(['a1::Hallo'], s)
    // Later correct answer for Hallo is skipped because it is in failed set
    const stepHallo: BankTranslateMcStep = {
      kind: 'translate-mc',
      word: makeWord('a1', 'Hallo', '你好'),
      promptDe: 'Hallo',
      optionsZh: ['你好'],
      answerZh: '你好',
    }
    expect(keysToMarkLearnedOnCorrect(stepHallo, failed)).toEqual([])
    // Tschüss was not failed → still markable
    const stepTschuess: BankTranslateMcStep = {
      kind: 'translate-mc',
      word: makeWord('a1', 'Tschüss', '再见'),
      promptDe: 'Tschüss',
      optionsZh: ['再见'],
      answerZh: '再见',
    }
    expect(keysToMarkLearnedOnCorrect(stepTschuess, failed)).toEqual(['a1::Tschüss'])
    // Hallo must not be in storage
    expect(loadBankLearned(s).has('a1::Hallo')).toBe(false)
  })

  it('(d) match: mismatched words not marked learned, clean ones are', () => {
    const s = memStorage()
    markBankLearned(['a1::Hallo', 'a1::Tschüss'], s)
    const step: BankMatchStep = {
      kind: 'match',
      words: [makeWord('a1', 'Hallo', '你好'), makeWord('a1', 'Tschüss', '再见')],
      pairs: [
        { id: 'a1::Hallo', german: 'Hallo', zh: '你好' },
        { id: 'a1::Tschüss', german: 'Tschüss', zh: '再见' },
      ],
    }
    const { clean, mismatched } = splitMatchWords(step, ['Hallo'])
    expect(mismatched.map((w) => w.key)).toEqual(['a1::Hallo'])
    expect(clean.map((w) => w.key)).toEqual(['a1::Tschüss'])
    // Simulate handleMatchComplete
    const failed = new Set<string>()
    for (const mw of mismatched) failed.add(mw.key)
    unmarkBankLearned(mismatched.map((w) => w.key), s)
    const cleanKeys = clean.map((w) => w.key).filter((k) => !failed.has(k))
    if (cleanKeys.length) markBankLearned(cleanKeys, s)
    const learned = loadBankLearned(s)
    expect(learned.has('a1::Hallo')).toBe(false)
    expect(learned.has('a1::Tschüss')).toBe(true)
  })

  it('(e) after new learning session judged 学会 it can be learned again', () => {
    const s = memStorage()
    markBankLearned(['a1::Hallo'], s)
    const failed = new Set<string>(['a1::Hallo'])
    // Test-unknown: remove from storage
    unmarkBankLearned(['a1::Hallo'], s)
    expect(loadBankLearned(s).has('a1::Hallo')).toBe(false)
    // New learning session resets failed set; finalizePartition marks known
    failed.delete('a1::Hallo')
    markBankLearned(['a1::Hallo'], s)
    expect(loadBankLearned(s).has('a1::Hallo')).toBe(true)
  })
})

describe('COM-34 follow-up: BankVocabPanel source-level guards', () => {
  const src = readFileSync(
    fileURLToPath(new URL('../components/BankVocabPanel.tsx', import.meta.url)),
    'utf8',
  )

  it('onWrongContinue retries once with a rotated step kind, then records test-unknown', () => {
    expect(src).toContain('buildSingleRetryStep(word, sessionWords, step.kind)')
    expect(src).toContain('retriedRef.current.add(word.key)')
    expect(src).toMatch(/recordTestUnknownBatch\(\[word\]\)/)
  })

  it('recordTestDontKnow records the word as test-unknown', () => {
    expect(src).toMatch(/const recordTestDontKnow = \(step: BankRoundStep\) => \{\s*\n\s*if \(step\.kind === 'match'\) return\s*\n\s*recordTestUnknownBatch\(\[step\.word\]\)/)
  })

  it('startSession does NOT reset testFailedRef (failures persist across sessions until judged 学会)', () => {
    expect(src).not.toMatch(/testFailedRef\.current = new Set\(\)/)
  })

  it('InlineMatchStep reports a mismatch immediately via onMismatch', () => {
    expect(src).toMatch(/mismatchedRef\.current\.add\(german\)\s*\n\s*onMismatch\?\.\(german\)/)
  })

  it('InlineMatchStep bidirectional pick + PC keyboard selection', () => {
    expect(src).toContain("pick('de', p.german)")
    expect(src).toContain("pick('zh', zh)")
    expect(src).toContain('matchKeySelection(e.key, b.left.length, b.right.length)')
    expect(src).not.toContain('selWord')
  })
})

import { describe, expect, it } from 'vitest'
import type { BankCategory } from '../types'
import { bankLearnedKey } from './bank-learned'
import {
  mergeLearnMarks,
  nextPhaseAfterLearnMarks,
  orderedLearnQueue,
  partitionAfterFilters,
  phaseChip,
  pickLearnBatch,
  shuffledFilterQueue,
  shuffledLearnQueue,
  startLearnSession,
  testsUnlocked,
  weakQueueFromMarks,
  buildTestStepsForWords,
} from './bank-vocab-learn'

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

describe('bank-vocab-learn COM-29', () => {
  it('round1 preserves category order (unseen first slice)', () => {
    const { words } = pickLearnBatch(cat, new Set(), 10)
    expect(words.map((w) => w.german)).toEqual(
      Array.from({ length: 10 }, (_, i) => `Wort${i}`),
    )
    expect(orderedLearnQueue(words).map((w) => w.german)).toEqual(words.map((w) => w.german))
  })

  it('round2 is a permutation of the same batch', () => {
    const session = startLearnSession(cat, new Set(), 10, rng)
    expect(session).not.toBeNull()
    const a = session!.learn1Queue.map((w) => w.key).sort()
    const b = session!.learn2Queue.map((w) => w.key).sort()
    expect(b).toEqual(a)
    // With fixed rng, likely shuffled relative to ordered — allow equal only if size≤1
    expect(session!.learn2Queue).toHaveLength(session!.learn1Queue.length)
  })

  it('weak queue comes from 不认识 marks', () => {
    const { words } = pickLearnBatch(cat, new Set(), 5)
    const marks = new Map([
      [words[0].key, true],
      [words[1].key, false],
      [words[2].key, true],
      // words[3] missing → unknown
      [words[4].key, false],
    ])
    const weak = weakQueueFromMarks(words, marks)
    expect(weak.map((w) => w.german)).toEqual(['Wort1', 'Wort3', 'Wort4'])
  })

  it('mergeLearnMarks: 不认识 on either pass keeps weak', () => {
    const keys = [bankLearnedKey('demo', 'Wort0'), bankLearnedKey('demo', 'Wort1')]
    const a = new Map([[keys[0], true], [keys[1], true]])
    const b = new Map([[keys[0], true], [keys[1], false]])
    const merged = mergeLearnMarks(a, b, keys)
    expect(merged.get(keys[0])).toBe(true)
    expect(merged.get(keys[1])).toBe(false)
  })

  it('tests unlock only in test phase (no summary gate)', () => {
    expect(testsUnlocked('learn1')).toBe(false)
    expect(testsUnlocked('learn2')).toBe(false)
    expect(testsUnlocked('filter1')).toBe(false)
    expect(testsUnlocked('filter2')).toBe(false)
    expect(testsUnlocked('test')).toBe(true)
  })

  it('phase chips use 正序/乱序 labels', () => {
    expect(phaseChip('learn1')).toBe('正序')
    expect(phaseChip('learn2')).toBe('乱序')
    expect(phaseChip('filter1')).toBe('不会的单词 · 正序')
    expect(phaseChip('filter2')).toBe('不会的单词 · 乱序')
    expect(phaseChip('test')).toBe('测试')
  })

  it('skips filter when no weak words after learn2 → test', () => {
    expect(nextPhaseAfterLearnMarks('learn2', [])).toBe('test')
    expect(nextPhaseAfterLearnMarks('learn2', [{ key: 'x', categoryId: 'd', german: 'a', zh: 'b' }])).toBe(
      'filter1',
    )
    expect(nextPhaseAfterLearnMarks('filter1', [])).toBe('test')
    expect(nextPhaseAfterLearnMarks('filter2', [])).toBe('test')
  })

  it('shuffledFilterQueue returns a permutation of the same words', () => {
    const { words } = pickLearnBatch(cat, new Set(), 5)
    const shuffled = shuffledFilterQueue(words, rng)
    expect(shuffled.map((w) => w.key).sort()).toEqual(words.map((w) => w.key).sort())
  })

  it('partitionAfterFilters separates 学会 vs 不会', () => {
    const { words } = pickLearnBatch(cat, new Set(), 4)
    const learnMarks = new Map([
      [words[0].key, true],
      [words[1].key, false],
      [words[2].key, false],
      [words[3].key, false],
    ])
    const filter1 = new Map([
      [words[1].key, true],
      [words[2].key, false],
      [words[3].key, false],
    ])
    const filter2 = new Map([
      [words[2].key, true],
      [words[3].key, false],
    ])
    const { known, unknown } = partitionAfterFilters(words, learnMarks, filter1, filter2)
    expect(known.map((w) => w.german).sort()).toEqual(['Wort0', 'Wort1', 'Wort2'].sort())
    expect(unknown.map((w) => w.german)).toEqual(['Wort3'])
  })

  it('buildTestStepsForWords covers 补词/连线/翻译/默写 for every word', () => {
    const { words } = pickLearnBatch(cat, new Set(), 6)
    const steps = buildTestStepsForWords(words, rng)
    const cloze = steps.filter((s) => s.kind === 'cloze')
    const match = steps.filter((s) => s.kind === 'match')
    const mc = steps.filter((s) => s.kind === 'translate-mc')
    const dict = steps.filter((s) => s.kind === 'dictation')
    expect(cloze).toHaveLength(6)
    expect(mc).toHaveLength(6)
    expect(dict).toHaveLength(6)
    expect(match.length).toBeGreaterThan(0)
    const matchedKeys = new Set(
      match.flatMap((s) => (s.kind === 'match' ? s.words.map((w) => w.key) : [])),
    )
    for (const w of words) expect(matchedKeys.has(w.key)).toBe(true)
  })

  it('连线组内同义中文去重：sagen / sprechen 都是「说」只留一对', () => {
    const words = [
      { key: 'd::sagen', categoryId: 'd', german: 'sagen', zh: '说' },
      { key: 'd::sprechen', categoryId: 'd', german: 'sprechen', zh: '说' },
      { key: 'd::gehen', categoryId: 'd', german: 'gehen', zh: '走' },
      { key: 'd::laufen', categoryId: 'd', german: 'laufen', zh: '跑' },
    ]
    const steps = buildTestStepsForWords(words, rng)
    for (const s of steps) {
      if (s.kind !== 'match') continue
      const zhs = s.pairs.map((p) => p.zh)
      expect(new Set(zhs).size).toBe(zhs.length)
      const germans = new Set(s.words.map((w) => w.german))
      for (const p of s.pairs) expect(germans.has(p.german)).toBe(true)
    }
  })
})

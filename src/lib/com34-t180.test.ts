import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  BANK_LEARNED_STORAGE_KEY,
  loadBankLearned,
  markBankLearned,
  saveBankLearned,
} from './bank-learned'
import {
  BANK_TEST_FAILED_STORAGE_KEY,
  addBankTestFailed,
  canMarkLearnedFromTest,
  clearTestFailedForWords,
  keysToMarkLearnedOnCorrect,
  loadBankTestFailed,
  removeBankTestFailed,
} from './bank-test-unknown'
import {
  buildTestStepsForWords,
  nextPhaseAfterLearnMarks,
  phaseChip,
  shuffledFilterQueue,
  testsUnlocked,
} from './bank-vocab-learn'
import type { BankTranslateMcStep, BankWordRef } from './bank-vocab-round'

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

function makeWord(cat: string, german: string, zh: string, example?: string): BankWordRef {
  return { key: `${cat}::${german}`, categoryId: cat, german, zh, example }
}

describe('COM-34 / t180: clear learned + training order + persisted test-failed', () => {
  it('saveBankLearned([]) empties wortweg-bank-learned-v1', () => {
    const s = memStorage()
    markBankLearned(['a1::Hallo', 'a1::Tschüss'], s)
    expect(loadBankLearned(s).size).toBe(2)
    saveBankLearned([], s)
    expect(loadBankLearned(s).size).toBe(0)
    expect(s.raw.get(BANK_LEARNED_STORAGE_KEY)).toBe('[]')
  })

  it('phase labels are 正序 / 乱序 / 不会的单词', () => {
    expect(phaseChip('learn1')).toBe('正序')
    expect(phaseChip('learn2')).toBe('乱序')
    expect(phaseChip('filter1')).toBe('不会的单词 · 正序')
    expect(phaseChip('filter2')).toBe('不会的单词 · 乱序')
  })

  it('learning ends go to test, never summary', () => {
    expect(nextPhaseAfterLearnMarks('learn2', [])).toBe('test')
    expect(nextPhaseAfterLearnMarks('filter1', [])).toBe('test')
    expect(nextPhaseAfterLearnMarks('filter2', [{ key: 'x', categoryId: 'd', german: 'a', zh: 'b' }])).toBe(
      'test',
    )
    expect(testsUnlocked('test')).toBe(true)
    expect(testsUnlocked('filter2')).toBe(false)
  })

  it('shuffledFilterQueue keeps membership', () => {
    const words = [makeWord('d', 'a', '1'), makeWord('d', 'b', '2'), makeWord('d', 'c', '3')]
    const out = shuffledFilterQueue(words, () => 0.2)
    expect(out.map((w) => w.key).sort()).toEqual(words.map((w) => w.key).sort())
  })

  it('buildTestStepsForWords rotates 补词 → 连线 → 翻译 → 默写 covering each word', () => {
    const words = [
      makeWord('d', 'Apfel', '苹果', 'Ich esse Apfel.'),
      makeWord('d', 'Brot', '面包', 'Ich esse Brot.'),
      makeWord('d', 'Milch', '牛奶'),
      makeWord('d', 'Käse', '奶酪'),
    ]
    const steps = buildTestStepsForWords(words, () => 0.3)
    expect(steps.filter((s) => s.kind === 'cloze')).toHaveLength(4)
    expect(steps.filter((s) => s.kind === 'translate-mc')).toHaveLength(4)
    expect(steps.filter((s) => s.kind === 'dictation')).toHaveLength(4)
    expect(steps.some((s) => s.kind === 'match')).toBe(true)
    // Block order: cloze block first, then match, then mc, then dictation
    const kinds = steps.map((s) => s.kind)
    const firstCloze = kinds.indexOf('cloze')
    const firstMatch = kinds.indexOf('match')
    const firstMc = kinds.indexOf('translate-mc')
    const firstDict = kinds.indexOf('dictation')
    expect(firstCloze).toBeLessThan(firstMatch)
    expect(firstMatch).toBeLessThan(firstMc)
    expect(firstMc).toBeLessThan(firstDict)
  })

  it('persisted test-failed survives reload and blocks mark-learned', () => {
    const s = memStorage()
    markBankLearned(['a1::Hallo'], s)
    addBankTestFailed('a1::Hallo', s)
    expect(loadBankTestFailed(s).has('a1::Hallo')).toBe(true)
    expect(s.raw.get(BANK_TEST_FAILED_STORAGE_KEY)).toContain('Hallo')
    // Simulate refresh: new load
    const failed = loadBankTestFailed(s)
    expect(canMarkLearnedFromTest('a1::Hallo', failed)).toBe(false)
    const step: BankTranslateMcStep = {
      kind: 'translate-mc',
      word: makeWord('a1', 'Hallo', '你好'),
      promptDe: 'Hallo',
      optionsZh: ['你好'],
      answerZh: '你好',
    }
    expect(keysToMarkLearnedOnCorrect(step, failed)).toEqual([])
  })

  it('clearTestFailedForWords after re-learning allows mark again', () => {
    const s = memStorage()
    addBankTestFailed(['a1::Hallo', 'a1::Brot'], s)
    const left = clearTestFailedForWords([makeWord('a1', 'Hallo', '你好')], s)
    expect(left.has('a1::Hallo')).toBe(false)
    expect(left.has('a1::Brot')).toBe(true)
    expect(canMarkLearnedFromTest('a1::Hallo', left)).toBe(true)
  })

  it('removeBankTestFailed is idempotent', () => {
    const s = memStorage()
    addBankTestFailed('a1::Hallo', s)
    removeBankTestFailed('a1::Hallo', s)
    removeBankTestFailed('a1::Hallo', s)
    expect(loadBankTestFailed(s).size).toBe(0)
  })
})

describe('COM-34 / t180: BankVocabPanel source guards', () => {
  const src = readFileSync(
    fileURLToPath(new URL('../components/BankVocabPanel.tsx', import.meta.url)),
    'utf8',
  )

  it('清空 opens confirm Modal and saveBankLearned([]) on confirm', () => {
    expect(src).toContain('setConfirmClearLearned(true)')
    expect(src).toContain('清空已学过的单词？')
    expect(src).toContain('saveBankLearned([])')
    expect(src).toContain('不会删除 Headlist')
    expect(src).toContain('<Modal')
  })

  it('learning end uses beginTestsAfterLearning and does not write 学过 there', () => {
    expect(src).toContain('beginTestsAfterLearning')
    expect(src).not.toContain("view === 'summary'")
    expect(src).not.toContain('用学会的词开始测试')
    // beginTestsAfterLearning body should not call markBankLearned
    const start = src.indexOf('const beginTestsAfterLearning')
    const end = src.indexOf('const onStepCorrect', start)
    const body = src.slice(start, end)
    expect(body).toContain('clearTestFailedForWords')
    expect(body).not.toContain('markBankLearned')
  })

  it('filter2 queue is shuffled', () => {
    expect(src).toContain('shuffledFilterQueue(stillWeak)')
  })

  it('test misses persist via addBankTestFailed', () => {
    expect(src).toContain('addBankTestFailed')
    expect(src).toContain('loadBankTestFailed()')
  })

  it('exit test goes home, not summary', () => {
    expect(src).not.toContain("setPhase('summary')")
    expect(src).toContain("退出测试")
    expect(src).toContain("setView('home')")
    expect(src).not.toContain("setView('summary')")
  })
})

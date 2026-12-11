import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, beforeAll } from 'vitest'
import { BANK, resetWordBankForTests } from '../data/bank'
import { loadWordBankFromFile } from '../data/bank/loadWordBankFromFile'
import { bankLearnedKey, loadBankLearned, markBankLearned } from './bank-learned'
import { buildBankRound } from './bank-vocab-round'

const root = join(import.meta.dirname, '../..')


beforeAll(async () => {
  resetWordBankForTests()
  await loadWordBankFromFile(join(process.cwd(), 'public/data/word-bank.json'))
})

describe('COM-28 背单词 tab + bank round', () => {
  it('Study home tabs include 背单词 with BookA icon between 课程 and Anki', () => {
    const study = readFileSync(join(root, 'src/pages/Study.tsx'), 'utf8')
    expect(study).toContain("'quest' | 'course' | 'bank' | 'anki'")
    expect(study).toContain('study-tab-bank')
    expect(study).toContain('背单词')
    expect(study).toContain('BookA')
    expect(study).toContain('<BankVocabPanel')
    const quest = study.indexOf('study-tab-quest')
    const course = study.indexOf('study-tab-course')
    const bank = study.indexOf('study-tab-bank')
    const anki = study.indexOf('study-tab-anki')
    expect(quest).toBeGreaterThan(-1)
    expect(course).toBeGreaterThan(quest)
    expect(bank).toBeGreaterThan(course)
    expect(anki).toBeGreaterThan(bank)
  })

  it('BankVocabPanel persists 学过 and offers Headlist from learned', () => {
    const panel = readFileSync(join(root, 'src/components/BankVocabPanel.tsx'), 'utf8')
    expect(panel).toContain('loadBankLearned')
    expect(panel).toContain('markBankLearned')
    expect(panel).toContain('加入 Headlist')
    expect(panel).toContain('下一章')
    expect(panel).toContain('回到线路图')
    expect(panel).toContain('startChapterSession')
    expect(panel).toContain('BankVocabPath')
    expect(panel).toContain('bankPathFromCategories')
    expect(panel).toContain('markPathWordLearned')
    expect(panel).toContain('正序、乱序学一轮')
  })

  it('builds a 10-word mixed round from real BANK a1', () => {
    const a1 = BANK.find((c) => c.id === 'a1')
    expect(a1).toBeTruthy()
    const plan = buildBankRound(a1!, new Set(), 10, () => 0.3)
    expect(plan).not.toBeNull()
    expect(plan!.words.length).toBe(10)
    const kinds = new Set(plan!.steps.map((s) => s.kind))
    expect(kinds.has('match')).toBe(true)
    expect([...kinds].some((k) => k.startsWith('translate') || k === 'dictation' || k === 'cloze')).toBe(true)
  })

  it('learned storage round-trips in memory', () => {
    const mem = {
      data: '' as string,
      getItem: () => mem.data || null,
      setItem: (_k: string, v: string) => {
        mem.data = v
      },
    }
    markBankLearned(bankLearnedKey('a1', 'Hallo'), mem)
    expect(loadBankLearned(mem).has('a1::Hallo')).toBe(true)
  })
})

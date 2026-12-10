import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, beforeAll } from 'vitest'
import { BANK, resetWordBankForTests } from '../data/bank'
import { loadWordBankFromFile } from '../data/bank/loadWordBankFromFile'
import { startLearnSession, testsUnlocked } from './bank-vocab-learn'

const root = join(import.meta.dirname, '../..')


beforeAll(async () => {
  resetWordBankForTests()
  await loadWordBankFromFile(join(process.cwd(), 'public/data/word-bank.json'))
})

describe('COM-29 study tabs + learn-before-test', () => {
  it('every Study home tab has icon + column inner structure', () => {
    const study = readFileSync(join(root, 'src/pages/Study.tsx'), 'utf8')
    expect(study).toContain('Swords')
    expect(study).toContain('Map')
    expect(study).toContain('BookA')
    expect(study).toContain('Layers')
    expect(study).toContain('study-home-tab-inner')
    expect(study).toContain('study-home-tab-label')
    const css = readFileSync(join(root, 'src/index.css'), 'utf8')
    expect(css).toContain('flex-direction: column')
    expect(css).toContain('study-home-tab-label')
    expect(css).toContain('white-space: nowrap')
  })

  it('BankVocabPanel goes learn → rotating tests without summary gate', () => {
    const panel = readFileSync(join(root, 'src/components/BankVocabPanel.tsx'), 'utf8')
    expect(panel).toContain("view === 'learn'")
    expect(panel).toContain('beginTestsAfterLearning')
    expect(panel).not.toContain("view === 'summary'")
    expect(panel).not.toContain('用学会的词开始测试')
    expect(panel).toContain('正序、乱序学一轮')
    expect(testsUnlocked('learn1')).toBe(false)
    expect(testsUnlocked('test')).toBe(true)
  })

  it('startLearnSession ordered then shuffled on real BANK a1', () => {
    const a1 = BANK.find((c) => c.id === 'a1')
    expect(a1).toBeTruthy()
    const session = startLearnSession(a1!, new Set(), 10, () => 0.3)
    expect(session).not.toBeNull()
    expect(session!.learn1Queue).toHaveLength(10)
    expect(session!.learn1Queue.map((w) => w.key).sort()).toEqual(
      session!.learn2Queue.map((w) => w.key).sort(),
    )
  })
})

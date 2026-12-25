import { readFile } from 'node:fs/promises'
import type { BankCategory } from '../../types'
import { setWordBank, resetWordBankForTests, type WordBankFile } from './runtime'

/** Vitest/Node only — do not import from browser UI. */
export async function loadWordBankFromFile(filePath: string): Promise<BankCategory[]> {
  resetWordBankForTests()
  const raw = await readFile(filePath, 'utf8')
  const file = JSON.parse(raw) as WordBankFile
  const cats: BankCategory[] = file.categories.map((cat) => ({
    id: cat.id,
    name: cat.name,
    nameDe: cat.nameDe,
    entries: cat.entries.map((e) => ({
      german: e.german,
      zh: e.zh,
      plural: e.plural,
      example: e.example,
      source: e.source,
      lessonIds: e.lessonIds,
      level: e.level,
      confidence: e.confidence,
    })),
  }))
  setWordBank(cats)
  return cats
}

import { describe, expect, it, beforeAll } from 'vitest'
import { BANK, resetWordBankForTests } from '../data/bank'
import { loadWordBankFromFile } from '../data/bank/loadWordBankFromFile'
import { join } from 'node:path'
import {
  bankGroupIdFor,
  defaultGroupExpanded,
  filterBankCategories,
  filterGroupedBank,
  groupBankCategories,
} from './bank-groups'


beforeAll(async () => {
  resetWordBankForTests()
  await loadWordBankFromFile(join(process.cwd(), 'public/data/word-bank.json'))
})

describe('bank-groups', () => {
  it('assigns intro / theme / jiaocai membership', () => {
    expect(bankGroupIdFor('a1')).toBe('intro')
    expect(bankGroupIdFor('a2')).toBe('intro')
    expect(bankGroupIdFor('alltag')).toBe('theme')
    expect(bankGroupIdFor('jcalpha')).toBe('jiaocai')
  })

  it('groups in locked order with intro first', () => {
    const groups = groupBankCategories(BANK)
    expect(groups.map((g) => g.id)).toEqual(['intro', 'theme', 'jiaocai'])
    expect(groups[0].categories.map((c) => c.id)).toEqual(['a1', 'a2'])
    expect(groups[2].categories.every((c) => c.id.startsWith('jc'))).toBe(true)
  })

  it('defaults intro expanded and others collapsed', () => {
    expect(defaultGroupExpanded('intro', false)).toBe(true)
    expect(defaultGroupExpanded('theme', false)).toBe(false)
    expect(defaultGroupExpanded('jiaocai', false)).toBe(false)
    expect(defaultGroupExpanded('theme', true)).toBe(true)
  })

  it('filters by category name and by entries when query has 2+ chars', () => {
    const byName = filterBankCategories(BANK, 'A1')
    expect(byName.some((h) => h.category.id === 'a1')).toBe(true)
    const byEntry = filterBankCategories(BANK, 'Hallo')
    expect(byEntry.length).toBeGreaterThan(0)
    expect(byEntry.some((h) => h.entryHits.some((e) => /hallo/i.test(e.german)) || h.category.entries.some((e) => /hallo/i.test(e.german)))).toBe(true)
    const grouped = filterGroupedBank(BANK, 'Hallo')
    expect(grouped.every((g) => g.expanded)).toBe(true)
  })
})

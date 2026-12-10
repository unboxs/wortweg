import { describe, expect, it } from 'vitest'
import {
  BANK_LEARNED_STORAGE_KEY,
  bankLearnedKey,
  countLearnedInCategory,
  isBankLearned,
  loadBankLearned,
  markBankLearned,
  parseBankLearnedKey,
  saveBankLearned,
} from './bank-learned'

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

describe('bank-learned', () => {
  it('builds and parses stable keys', () => {
    const k = bankLearnedKey('a1', '  das Haus ')
    expect(k).toBe('a1::das Haus')
    expect(parseBankLearnedKey(k)).toEqual({ categoryId: 'a1', german: 'das Haus' })
  })

  it('persists learned set and counts per category', () => {
    const s = memStorage()
    markBankLearned(bankLearnedKey('a1', 'Hallo'), s)
    markBankLearned(['a1::Tschüss', 'alltag::Brot'], s)
    const learned = loadBankLearned(s)
    expect(learned.has('a1::Hallo')).toBe(true)
    expect(learned.has('a1::Tschüss')).toBe(true)
    expect(isBankLearned('alltag', 'Brot', learned)).toBe(true)
    expect(
      countLearnedInCategory(
        'a1',
        [{ german: 'Hallo' }, { german: 'Nein' }, { german: 'Tschüss' }],
        learned,
      ),
    ).toBe(2)
    expect(s.raw.get(BANK_LEARNED_STORAGE_KEY)).toContain('Hallo')
  })

  it('tolerates corrupt storage', () => {
    const s = memStorage({ [BANK_LEARNED_STORAGE_KEY]: '{not-json' })
    expect(loadBankLearned(s).size).toBe(0)
    saveBankLearned(['a1::x'], s)
    expect(loadBankLearned(s).has('a1::x')).toBe(true)
  })
})

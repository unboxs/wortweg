import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { buildBankPathOrder, normalizeBankHead, bankPathFromCategories } from './bank-path-order'
import type { BankCategory } from '../types'

function loadCats(): BankCategory[] {
  const j = JSON.parse(readFileSync('public/data/word-bank.json', 'utf8')) as {
    categories: BankCategory[]
  }
  return j.categories
}

describe('bank-path-order smoke on real bank', () => {
  it('orders compounds after parts and keeps false positives', () => {
    const ordered = buildBankPathOrder(loadCats())
    const idx = (h: string) => ordered.findIndex((w) => normalizeBankHead(w.german) === h)
    expect(idx('eis')).toBeGreaterThanOrEqual(0)
    expect(idx('kaffee')).toBeGreaterThanOrEqual(0)
    expect(idx('eiskaffee')).toBeGreaterThan(idx('eis'))
    expect(idx('eiskaffee')).toBeGreaterThan(idx('kaffee'))
    expect(idx('kindergarten')).toBeGreaterThan(idx('kind'))
    expect(idx('kindergarten')).toBeGreaterThan(idx('garten'))
    expect(idx('wohnzimmer')).toBeGreaterThan(idx('zimmer'))
    expect(idx('kühlschrank')).toBeGreaterThan(idx('schrank'))
    expect(idx('waschmaschine')).toBeGreaterThan(idx('maschine'))
    // false positives should exist and not be forced after accidental parts only — just ensure present
    expect(idx('programm')).toBeGreaterThanOrEqual(0)
    expect(idx('gehalt')).toBeGreaterThanOrEqual(0)
    expect(idx('nachbar')).toBeGreaterThanOrEqual(0)
    const chapters = bankPathFromCategories(loadCats())
    expect(chapters[0].newWords).toHaveLength(20)
    expect(chapters.length).toBe(Math.ceil(ordered.length / 20))
  })
})

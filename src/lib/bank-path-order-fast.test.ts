import { describe, expect, it } from 'vitest'
import type { BankCategory } from '../types'
import { bankPathFromCategories, buildBankPathOrder } from './bank-path-order'

function makeCategories(entries: Array<[german: string, zh: string]>): BankCategory[] {
  return [
    {
      id: 'cat-test',
      title: 'Test',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      entries: entries.map(([german, zh]) => ({ german, zh, example: '' })),
    } as any,
  ]
}

describe('COM-41 bank path ordering performance fixes', () => {
  it('caches chapters by categories identity so re-entry does not recompute', () => {
    const cats = makeCategories([
      ['wohnen', '居住'],
      ['das Zimmer', '房间'],
      ['das Wohnzimmer', '客厅'],
    ])
    const first = bankPathFromCategories(cats)
    const second = bankPathFromCategories(cats)
    expect(second).toBe(first)
  })

  it('still delays compounds behind their parts (stem rule intact)', () => {
    const ordered = buildBankPathOrder(
      makeCategories([
        ['das Wohnzimmer', '客厅'],
        ['wohnen', '居住'],
        ['das Zimmer', '房间'],
      ]),
    )
    const idx = (head: string) =>
      ordered.findIndex((w) => w.german.toLowerCase().includes(head))
    expect(idx('zimmer')).toBeLessThan(idx('wohnzimmer'))
    expect(idx('wohnen')).toBeLessThan(idx('wohnzimmer'))
  })

  it('does not mutate cached chapters across calls', () => {
    const cats = makeCategories([['der Apfel', '苹果']])
    const a = bankPathFromCategories(cats)
    const b = bankPathFromCategories(cats)
    expect(b).toEqual(a)
    expect(a).toHaveLength(1)
  })
})

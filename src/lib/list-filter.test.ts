import { describe, expect, it } from 'vitest'
import { filterListEntries, windowedSlice } from './list-filter'

describe('list-filter', () => {
  const entries = [
    { german: 'Haus', zh: '房子', mastered: false },
    { german: 'Apfel', zh: '苹果', mastered: true },
    { german: 'Bahn', zh: '火车', mastered: false },
  ]

  it('filters by status and query', () => {
    expect(filterListEntries(entries, '', 'mastered')).toEqual([entries[1]])
    expect(filterListEntries(entries, '房', 'all').map((e) => e.german)).toEqual(['Haus'])
    expect(filterListEntries(entries, 'apfel', 'all').map((e) => e.german)).toEqual(['Apfel'])
  })

  it('windows long lists', () => {
    const many = Array.from({ length: 100 }, (_, i) => ({ german: `W${i}`, zh: `${i}`, mastered: false }))
    const page = windowedSlice(many, 0, 60)
    expect(page.items).toHaveLength(60)
    expect(page.hasMore).toBe(true)
    expect(page.total).toBe(100)
  })
})

// Headlist / 长词表过滤：紧凑展示用。
export type ListEntryFilter = 'all' | 'active' | 'mastered'

export function filterListEntries<T extends { german: string; zh: string; mastered?: boolean; en?: string }>(
  entries: T[],
  query: string,
  filter: ListEntryFilter,
): T[] {
  const q = query.trim().toLowerCase()
  return entries.filter((e) => {
    if (filter === 'active' && e.mastered) return false
    if (filter === 'mastered' && !e.mastered) return false
    if (!q) return true
    return (
      e.german.toLowerCase().includes(q) ||
      e.zh.toLowerCase().includes(q) ||
      (e.en ? e.en.toLowerCase().includes(q) : false)
    )
  })
}

/** 超过阈值时做窗口切片，避免一次挂载数百行。 */
export function windowedSlice<T>(items: T[], offset: number, limit: number): { items: T[]; offset: number; hasMore: boolean; total: number } {
  const start = Math.max(0, offset)
  const end = Math.min(items.length, start + Math.max(1, limit))
  return {
    items: items.slice(start, end),
    offset: start,
    hasMore: end < items.length,
    total: items.length,
  }
}

export function firstLetterKey(german: string): string {
  const ch = german.trim().charAt(0).toLocaleUpperCase('de')
  if (/[A-ZÄÖÜ]/.test(ch)) return ch === 'Ä' || ch === 'Ö' || ch === 'Ü' ? ch : ch
  return '#'
}

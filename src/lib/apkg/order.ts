/** 按导入时的牌组顺序排列。guids 里没有的词条排在后面，顺序稳定。 */
export function notesInDeckOrder<T extends { guid: string }>(notes: T[], guids: string[]): T[] {
  const rank = new Map(guids.map((guid, index) => [guid, index]))
  return notes.slice().sort((a, b) => {
    const left = rank.get(a.guid)
    const right = rank.get(b.guid)
    if (left == null && right == null) return a.guid.localeCompare(b.guid)
    if (left == null) return 1
    if (right == null) return -1
    return left - right
  })
}

/** 从牌组顺序里取下一批。afterGuid 是上一批的最后一张；到末尾后回到开头。 */
export function takeInDeckOrder<T extends { guid: string }>(
  notes: T[],
  guids: string[],
  limit: number,
  afterGuid?: string,
): T[] {
  const ordered = notesInDeckOrder(notes, guids)
  if (ordered.length === 0 || limit <= 0) return []
  let start = 0
  if (afterGuid) {
    const at = ordered.findIndex((note) => note.guid === afterGuid)
    start = at >= 0 ? at + 1 : 0
    if (start >= ordered.length) start = 0
  }
  return ordered.slice(start, start + limit)
}

/**
 * 按牌组记录的 guid 顺序排列。这个顺序来自 apkg 里卡片的 due、模板、卡片 id，不是重新洗牌。
 * 名单里没有的词条排在后面。
 */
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

/** 优先用牌组上保存的顺序。笔记里多出来的 guid 按它们原来的先后补在末尾。 */
export function guidsInDeckOrder(preferred: string[] | undefined, notes: { guid: string }[]): string[] {
  const present = new Set(notes.map((note) => note.guid))
  const ordered: string[] = []
  const seen = new Set<string>()
  for (const guid of preferred ?? []) {
    if (typeof guid !== 'string' || !present.has(guid) || seen.has(guid)) continue
    seen.add(guid)
    ordered.push(guid)
  }
  for (const note of notes) {
    if (seen.has(note.guid)) continue
    seen.add(note.guid)
    ordered.push(note.guid)
  }
  return ordered
}

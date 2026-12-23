/**
 * 单词分类（章节概览用）：按构词规则推断词性与冠词性别。
 * - 名词：有冠词、由词尾/末词根推出性别，或带名词派生词尾（-ung/-chen…）；
 * - 动词：拆出动词词尾且词干在动词词干集里（erhalten → erhalt·en）；
 * - 形容词：带形容词派生词尾（-lich/-bar/-ig…）或最高级；
 * - 其它：副词、短语等无法可靠判断的。
 * 词库没有标注词性，这里只做保守推断：宁可归入「其它」，不硬猜。
 */
import { analyzeWord, type Gender, type WordMaps } from './word-structure'

export type WordPos = 'noun' | 'verb' | 'adjective' | 'other'

export interface WordClass {
  pos: WordPos
  gender?: Gender
}

export function classifyWord(
  input: { german: string; zh?: string },
  maps?: WordMaps,
): WordClass {
  const segments = analyzeWord(input.german, {
    lemmaSet: maps?.lemmaSet,
    glosses: maps?.glosses,
    stems: maps?.stems,
    genders: maps?.genders,
  })
  const gender = segments.find((s) => s.gender)?.gender
  const hasArticle = segments.some((s) => s.kind === 'article-m' || s.kind === 'article-f' || s.kind === 'article-n')
  const hasNounMarker = segments.some(
    (s) => s.kind === 'noun-suffix' || s.kind === 'diminutive' || s.kind === 'plural',
  )
  const hasVerbMarker = segments.some((s) => s.kind === 'verb-ending')
  const hasAdjMarker = segments.some((s) => s.kind === 'adj-suffix' || s.kind === 'adj-ending')

  if (hasArticle || gender || hasNounMarker) return { pos: 'noun', gender }
  if (hasVerbMarker) return { pos: 'verb' }
  if (hasAdjMarker) return { pos: 'adjective' }
  return { pos: 'other' }
}

export interface OverviewGroup {
  id: string
  title: string
  items: Array<{ german: string; zh: string; cls: WordClass; review?: boolean }>
}

const GENDER_TITLE: Record<Gender, string> = {
  m: '名词 · 阳性 (der)',
  f: '名词 · 阴性 (die)',
  n: '名词 · 中性 (das)',
}

/** 章节概览分组：名词按性别，其后动词、形容词、其它；空组不出现，组内保持原顺序。 */
export function groupForOverview(
  words: ReadonlyArray<{ german: string; zh: string; review?: boolean }>,
  maps?: WordMaps,
): OverviewGroup[] {
  const buckets = new Map<string, OverviewGroup>()
  const order = ['nm', 'nf', 'nn', 'nx', 'verb', 'adj', 'other']
  const titleOf = (id: string): string => {
    if (id === 'verb') return '动词'
    if (id === 'adj') return '形容词'
    if (id === 'other') return '其它（副词/短语）'
    if (id === 'nx') return '名词 · 性别未定'
    return GENDER_TITLE[id.slice(1) as Gender]
  }
  for (const w of words) {
    const cls = classifyWord(w, maps)
    const id = cls.pos === 'noun' ? `n${cls.gender ?? 'x'}` : cls.pos === 'verb' ? 'verb' : cls.pos === 'adjective' ? 'adj' : 'other'
    if (!buckets.has(id)) buckets.set(id, { id, title: titleOf(id), items: [] })
    buckets.get(id)!.items.push({ ...w, cls })
  }
  return order
    .filter((id) => buckets.has(id))
    .map((id) => buckets.get(id)!)
}

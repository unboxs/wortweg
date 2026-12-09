import type { CourseItem } from '../types'
import l11 from './units/pd-a1-l1-1.json'
import l12 from './units/pd-a1-l1-2.json'
import l13 from './units/pd-a1-l1-3.json'
import l14 from './units/pd-a1-l1-4.json'
import l15 from './units/pd-a1-l1-5.json'
import l16 from './units/pd-a1-l1-6.json'
import l17 from './units/pd-a1-l1-7.json'
import l18 from './units/pd-a1-l1-8.json'

type RawUnit = { items?: CourseItem[] }

/** 第 1 课各小节的本地练习词（真实中文），供连线/翻译/句子补齐题池使用。 */
export const L1_SEED_ITEMS_BY_UNIT_ID: Record<string, CourseItem[]> = {
  'pd-a1-l1-1': ((l11 as RawUnit).items ?? []) as CourseItem[],
  'pd-a1-l1-2': ((l12 as RawUnit).items ?? []) as CourseItem[],
  'pd-a1-l1-3': ((l13 as RawUnit).items ?? []) as CourseItem[],
  'pd-a1-l1-4': ((l14 as RawUnit).items ?? []) as CourseItem[],
  'pd-a1-l1-5': ((l15 as RawUnit).items ?? []) as CourseItem[],
  'pd-a1-l1-6': ((l16 as RawUnit).items ?? []) as CourseItem[],
  'pd-a1-l1-7': ((l17 as RawUnit).items ?? []) as CourseItem[],
  'pd-a1-l1-8': ((l18 as RawUnit).items ?? []) as CourseItem[],
}

const PLACEHOLDER = '（笔记短语）'

function hasRealZh(it: CourseItem): boolean {
  if (!it.zh || it.zh === PLACEHOLDER) return false
  if (it.sentenceZh === PLACEHOLDER) return false
  return true
}

/** 已完成的走遍德国小节里，能拿到本地真实词句的部分。 */
export function itemsForCompletedPasswort(completedUnitIds: string[]): CourseItem[] {
  const out: CourseItem[] = []
  const seen = new Set<string>()
  for (const id of completedUnitIds) {
    const items = L1_SEED_ITEMS_BY_UNIT_ID[id]
    if (!items) continue
    for (const it of items) {
      if (seen.has(it.id) || !hasRealZh(it)) continue
      seen.add(it.id)
      out.push(it)
    }
  }
  return out
}

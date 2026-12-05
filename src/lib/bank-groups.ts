// 词库主题分组与搜索：不改动 bank 词条本身。
import type { BankCategory, BankEntry } from '../types'

export type BankGroupId = 'intro' | 'theme' | 'jiaocai'

export interface BankGroupDef {
  id: BankGroupId
  label: string
  /** 固定 id 顺序；教材组用 id 前缀 jc */
  ids?: readonly string[]
}

export const BANK_GROUP_DEFS: readonly BankGroupDef[] = [
  { id: 'intro', label: '入门', ids: ['a1', 'a2'] },
  {
    id: 'theme',
    label: '主题',
    ids: [
      'alltag',
      'arbeit',
      'reisen',
      'gefuehle',
      'meinung',
      'abstrakt',
      'bildung',
      'gesundheit',
      'wirtschaft',
      'umwelt',
      'zeit',
      'verben',
      'wendungen',
    ],
  },
  { id: 'jiaocai', label: '教材' },
]

export function bankGroupIdFor(categoryId: string): BankGroupId {
  if (categoryId === 'a1' || categoryId === 'a2') return 'intro'
  if (categoryId.startsWith('jc')) return 'jiaocai'
  return 'theme'
}

export function groupBankCategories(categories: BankCategory[]): { id: BankGroupId; label: string; categories: BankCategory[] }[] {
  const byId = new Map(categories.map((c) => [c.id, c]))
  const used = new Set<string>()
  const groups: { id: BankGroupId; label: string; categories: BankCategory[] }[] = []

  for (const def of BANK_GROUP_DEFS) {
    const cats: BankCategory[] = []
    if (def.id === 'jiaocai') {
      for (const c of categories) {
        if (c.id.startsWith('jc')) {
          cats.push(c)
          used.add(c.id)
        }
      }
    } else if (def.ids) {
      for (const id of def.ids) {
        const c = byId.get(id)
        if (c) {
          cats.push(c)
          used.add(id)
        }
      }
    }
    groups.push({ id: def.id, label: def.label, categories: cats })
  }

  // 未归类的主题（若有）挂到主题组末尾，避免丢失
  const theme = groups.find((g) => g.id === 'theme')
  if (theme) {
    for (const c of categories) {
      if (!used.has(c.id) && !c.id.startsWith('jc') && c.id !== 'a1' && c.id !== 'a2') {
        theme.categories.push(c)
      }
    }
  }
  return groups
}

/** 默认：入门展开，主题/教材折叠。有搜索时全部展开。 */
export function defaultGroupExpanded(groupId: BankGroupId, searching: boolean): boolean {
  if (searching) return true
  return groupId === 'intro'
}

export interface BankCategoryHit {
  category: BankCategory
  /** 因词条命中时附带若干条，否则为空 */
  entryHits: BankEntry[]
}

/**
 * 搜索：按主题名；输入 ≥2 字符时也扫德语/中文词条。
 * 空查询返回全部主题（无 entryHits）。
 */
export function filterBankCategories(
  categories: BankCategory[],
  query: string,
): BankCategoryHit[] {
  const q = query.trim().toLowerCase()
  if (!q) return categories.map((category) => ({ category, entryHits: [] }))

  const out: BankCategoryHit[] = []
  for (const category of categories) {
    const nameHit =
      category.name.toLowerCase().includes(q) ||
      category.nameDe.toLowerCase().includes(q) ||
      category.id.toLowerCase().includes(q)
    const entryHits =
      q.length >= 2
        ? category.entries.filter(
            (e) => e.german.toLowerCase().includes(q) || e.zh.toLowerCase().includes(q),
          )
        : []
    if (nameHit || entryHits.length > 0) {
      out.push({ category, entryHits: nameHit ? [] : entryHits.slice(0, 8) })
    }
  }
  return out
}

export function filterGroupedBank(
  categories: BankCategory[],
  query: string,
): { id: BankGroupId; label: string; categories: BankCategory[]; expanded: boolean; hits: BankCategoryHit[] }[] {
  const searching = query.trim().length > 0
  const hits = filterBankCategories(categories, query)
  const hitIds = new Set(hits.map((h) => h.category.id))
  const hitMap = new Map(hits.map((h) => [h.category.id, h]))
  return groupBankCategories(categories)
    .map((g) => {
      const cats = searching ? g.categories.filter((c) => hitIds.has(c.id)) : g.categories
      return {
        ...g,
        categories: cats,
        expanded: defaultGroupExpanded(g.id, searching) || (searching && cats.length > 0),
        hits: cats.map((c) => hitMap.get(c.id) ?? { category: c, entryHits: [] }),
      }
    })
    .filter((g) => !searching || g.categories.length > 0)
}

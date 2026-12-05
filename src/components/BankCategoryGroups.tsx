import { useMemo, useState } from 'react'
import { ChevronDown, Search } from 'lucide-react'
import type { BankCategory } from '../types'
import { filterGroupedBank, type BankGroupId } from '../lib/bank-groups'

type CountFn = (cat: BankCategory) => { label: string; disabled?: boolean }

/**
 * 分组词库主题：入门默认展开，主题/教材默认折叠；带搜索。
 */
export default function BankCategoryGroups({
  categories,
  selectedId,
  onSelect,
  countFor,
  showSearch = true,
  searchPlaceholder = '搜索主题或词条…',
  chipClassName,
  layout = 'chips',
}: {
  categories: BankCategory[]
  selectedId?: string | null
  onSelect: (cat: BankCategory) => void
  countFor?: CountFn
  showSearch?: boolean
  searchPlaceholder?: string
  chipClassName?: (args: { selected: boolean; disabled: boolean; category: BankCategory }) => string
  layout?: 'chips' | 'stack'
}) {
  const [query, setQuery] = useState('')
  const grouped = useMemo(() => filterGroupedBank(categories, query), [categories, query])
  const [open, setOpen] = useState<Record<BankGroupId, boolean>>(() => ({
    intro: true,
    theme: false,
    jiaocai: false,
  }))

  const searching = query.trim().length > 0

  const defaultChip = ({ selected, disabled }: { selected: boolean; disabled: boolean }) => {
    if (disabled)
      return 'chip cursor-not-allowed border border-zinc-200 text-[12px] text-zinc-300 dark:border-white/10 dark:text-zinc-600'
    if (selected)
      return 'chip border border-amber-400/60 bg-amber-400/10 text-[12px] text-amber-600 dark:text-amber-300'
    return 'chip border border-zinc-200 text-[12px] text-zinc-600 hover:border-amber-400/60 hover:text-amber-600 dark:border-white/10 dark:text-zinc-300 dark:hover:text-amber-300'
  }

  return (
    <div className="space-y-3">
      {showSearch && (
        <div className="relative">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            className="input h-10 pl-9 text-sm"
            placeholder={searchPlaceholder}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="搜索词库主题"
          />
        </div>
      )}

      {grouped.map((g) => {
        const expanded = searching ? true : open[g.id]
        return (
          <div key={g.id} className="rounded-xl border border-zinc-200/80 dark:border-white/10">
            <button
              type="button"
              className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-left"
              onClick={() => setOpen((prev) => ({ ...prev, [g.id]: !prev[g.id] }))}
              aria-expanded={expanded}
            >
              <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                {g.label}
                <span className="ml-1.5 tabular-nums opacity-60">{g.categories.length}</span>
              </span>
              <ChevronDown
                size={14}
                className={`text-zinc-400 transition ${expanded ? 'rotate-180' : ''}`}
              />
            </button>
            {expanded && (
              <div className={`border-t border-zinc-100 px-3 py-3 dark:border-white/5 ${layout === 'stack' ? 'flex flex-col gap-2' : 'flex flex-wrap gap-1.5'}`}>
                {g.hits.map(({ category, entryHits }) => {
                  const meta = countFor?.(category)
                  const disabled = meta?.disabled ?? category.entries.length === 0
                  const selected = selectedId === category.id
                  const cls = chipClassName
                    ? chipClassName({ selected, disabled, category })
                    : defaultChip({ selected, disabled })
                  return (
                    <button
                      key={category.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => onSelect(category)}
                      className={cls}
                      title={entryHits.length ? entryHits.map((e) => e.german).join(' · ') : category.name}
                    >
                      <span className={category.id.startsWith('jc') ? 'max-w-[9.5rem] truncate' : undefined}>
                        {category.name}
                      </span>
                      <span className="tabular-nums opacity-50">{meta?.label ?? category.entries.length}</span>
                    </button>
                  )
                })}
                {g.hits.length === 0 && (
                  <span className="text-[11px] text-zinc-400">没有匹配的主题</span>
                )}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

import { BANK } from '../data/bank'
import { useImportedDecks } from '../hooks/useImportedDecks'
import {
  useMasteredCount,
  useWritingLists,
  type PracticeSource,
} from '../hooks/usePracticePool'

interface Props {
  value: PracticeSource | null
  onChange: (source: PracticeSource) => void
  mode?: 'match' | 'sentence'
}

function chipClass(selected: boolean, disabled = false) {
  if (disabled)
    return 'chip cursor-not-allowed border border-zinc-200 text-zinc-300 dark:border-white/10 dark:text-zinc-600'
  if (selected)
    return 'chip border border-amber-400/60 bg-amber-400/10 text-amber-600 dark:text-amber-300'
  return 'chip border border-zinc-200 text-zinc-600 hover:border-amber-400/60 hover:text-amber-600 dark:border-white/10 dark:text-zinc-300 dark:hover:text-amber-300'
}

export default function PracticeSourcePicker({ value, onChange }: Props) {
  const { decks, ready } = useImportedDecks()
  const masteredCount = useMasteredCount()
  const writingLists = useWritingLists()

  const isSelected = (src: PracticeSource) => {
    if (!value) return false
    if (src.kind !== value.kind) return false
    if ('id' in src && 'id' in value) return src.id === value.id
    return true
  }

  return (
    <div className="space-y-4">
      <div>
        <div className="mb-2 text-xs text-zinc-500 dark:text-zinc-400">已掌握</div>
        <button
          type="button"
          className={chipClass(isSelected({ kind: 'mastered' }), masteredCount === 0)}
          disabled={masteredCount === 0}
          onClick={() => onChange({ kind: 'mastered' })}
        >
          已掌握
          <span className="tabular-nums opacity-50">{masteredCount}</span>
        </button>
      </div>

      <div>
        <div className="mb-2 text-xs text-zinc-500 dark:text-zinc-400">词库主题</div>
        <div className="flex flex-wrap gap-1.5">
          {BANK.map((b) => {
            const src: PracticeSource = { kind: 'bank', id: b.id }
            const empty = b.entries.length === 0
            return (
              <button
                key={b.id}
                type="button"
                className={chipClass(isSelected(src), empty)}
                disabled={empty}
                onClick={() => onChange(src)}
              >
                {b.name}
                <span className="tabular-nums opacity-50">{b.entries.length}</span>
              </button>
            )
          })}
        </div>
      </div>

      {decks.length > 0 && (
        <div>
          <div className="mb-2 text-xs text-zinc-500 dark:text-zinc-400">已导入</div>
          <div className="flex flex-wrap gap-1.5">
            {decks.map((d) => {
              const src: PracticeSource = { kind: 'import', id: d.id }
              return (
                <button
                  key={d.id}
                  type="button"
                  className={chipClass(isSelected(src), !ready)}
                  disabled={!ready}
                  onClick={() => onChange(src)}
                >
                  {d.name}
                  {d.level && <span className="opacity-70">{d.level}</span>}
                  <span className="tabular-nums opacity-50">{d.noteCount}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {writingLists.length > 0 && (
        <div>
          <div className="mb-2 text-xs text-zinc-500 dark:text-zinc-400">当前 Headlist</div>
          <div className="flex flex-wrap gap-1.5">
            {writingLists.map((l) => {
              const src: PracticeSource = { kind: 'list', id: l.id }
              return (
                <button
                  key={l.id}
                  type="button"
                  className={chipClass(isSelected(src))}
                  onClick={() => onChange(src)}
                >
                  {l.name}
                  <span className="tabular-nums opacity-50">{l.count}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

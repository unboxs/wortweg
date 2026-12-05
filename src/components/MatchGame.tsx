import { useEffect, useState, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { Link2, X } from 'lucide-react'
import { useStore } from '../store'
import { addError, loadCourseProgress, saveCourseProgress } from '../lib/course-progress'
import { uniqueMatchPairs, makeMatchRound, gradeMatch, type MatchRound } from '../lib/practice-games'
import { usePracticePool, type PracticeSource } from '../hooks/usePracticePool'
import PracticeSourcePicker from './PracticeSourcePicker'

/**
 * 连线练习：左词右义，点词点义配对。
 * 一轮 5–8 对（词少也可以更少）。词源可选已掌握、词库、已导入牌组或正在抄写的 Headlist。
 */

export default function MatchGame({
  onExit,
  fixedEntries,
  onCourseComplete,
}: {
  onExit: () => void
  /** 课程连线：固定词对（含 itemId），跳过词源选择，一轮后可完成本课 */
  fixedEntries?: { id?: string; german: string; zh: string }[]
  onCourseComplete?: () => void
}) {
  const recordStudy = useStore((s) => s.recordStudy)
  const courseMode = Boolean(fixedEntries)
  const [source, setSource] = useState<PracticeSource | null>(null)
  const [picking, setPicking] = useState(!courseMode)
  const pool = usePracticePool(courseMode ? null : source)
  const [round, setRound] = useState(0)
  const [batch, setBatch] = useState<MatchRound | null>(null)
  const [usedIds, setUsedIds] = useState<string[]>([])
  const [locked, setLocked] = useState<Set<string>>(new Set())
  const [selWord, setSelWord] = useState<string | null>(null)
  const [wrongZh, setWrongZh] = useState<string | null>(null)
  const [complete, setComplete] = useState(false)

  const allPairs = courseMode
    ? (fixedEntries ?? [])
        .filter((e) => e.german.trim() && e.zh.trim())
        .map((e, i) => ({
          id: e.id ?? String(i),
          german: e.german.trim(),
          zh: e.zh.trim(),
        }))
    : uniqueMatchPairs(pool.entries.map((e) => ({ german: e.german, zh: e.zh })))

  const beginRound = (pairs = allPairs, used = usedIds) => {
    const next = makeMatchRound(pairs, used)
    setBatch(next)
    setLocked(new Set())
    setSelWord(null)
    setWrongZh(null)
    setComplete(false)
    return next
  }

  // 词源载入完成后开第一轮（课程模式用 fixedEntries）
  useEffect(() => {
    if (courseMode) {
      setRound(0)
      setUsedIds([])
      beginRound(allPairs, [])
      return
    }
    if (picking || !source || pool.loading) return
    setRound(0)
    setUsedIds([])
    beginRound(uniqueMatchPairs(pool.entries.map((e) => ({ german: e.german, zh: e.zh }))), [])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picking, source, pool.loading, pool.entries, courseMode])

  const chooseSource = (next: PracticeSource) => {
    setSource(next)
    setPicking(false)
  }

  const changeSource = () => {
    setPicking(true)
    setBatch(null)
    setRound(0)
    setUsedIds([])
    setLocked(new Set())
    setSelWord(null)
    setWrongZh(null)
    setComplete(false)
  }

  const tapWord = (g: string) => {
    if (complete || locked.has(g)) return
    setSelWord(g === selWord ? null : g)
    setWrongZh(null)
  }

  const tapZh = (zh: string) => {
    if (complete || !selWord || !batch) return
    const result = gradeMatch(selWord, zh, batch.pairs)
    if (result === 'correct') {
      const willComplete = locked.size + 1 === batch.pairs.length
      const word = selWord
      setLocked((prev) => {
        const next = new Set(prev)
        next.add(word)
        return next
      })
      setSelWord(null)
      recordStudy(1)
      if (willComplete) setComplete(true)
    } else if (result === 'wrong') {
      if (courseMode && selWord) {
        const pair = (fixedEntries ?? []).find((p) => p.german === selWord)
        if (pair?.id) {
          const next = addError(loadCourseProgress(), pair.id)
          saveCourseProgress(next)
        }
      }
      setWrongZh(zh)
      window.setTimeout(() => setWrongZh(null), 550)
      setSelWord(null)
    }
  }

  const nextRound = () => {
    if (!batch) return
    const used = [...usedIds, ...batch.pairs.map((p) => p.id)]
    setUsedIds(used)
    const next = beginRound(allPairs, used)
    if (next) setRound((r) => r + 1)
  }

  const cellCls = (state: 'idle' | 'sel' | 'locked' | 'wrong') =>
    `card cursor-pointer p-3 text-center text-sm transition ${
      state === 'sel'
        ? 'border-amber-400/70 bg-amber-400/10 text-amber-600 dark:text-amber-300'
        : state === 'locked'
          ? 'border-emerald-400/50 bg-emerald-400/10 text-emerald-600 opacity-60 dark:border-emerald-400/30 dark:text-emerald-300'
          : state === 'wrong'
            ? 'border-red-400 bg-red-50 text-red-500 dark:border-red-500/60 dark:bg-red-500/10 dark:text-red-400'
            : 'hover:border-zinc-300 dark:hover:border-white/20'
    }`

  const header = (title: string, right?: ReactNode) => (
    <div className="flex items-center justify-between">
      <button
        type="button"
        onClick={onExit}
        className="cursor-pointer rounded-lg p-1.5 text-zinc-400 transition hover:text-zinc-700 dark:hover:text-zinc-200"
        aria-label="退出"
      >
        <X size={18} />
      </button>
      <div className="flex items-center gap-2 text-sm font-semibold text-zinc-500 dark:text-zinc-400">
        <Link2 size={16} className="text-amber-500 dark:text-amber-300" />
        {title}
      </div>
      {right ?? <span className="w-8" />}
    </div>
  )

  if (picking || !source) {
    return (
      <div className="drill-shell mx-auto flex min-h-dvh w-full max-w-lg flex-col">
        {header('连线')}
        <p className="mt-3 text-center text-xs text-zinc-400 dark:text-zinc-500">
          先点一个德语词，再点它对应的释义。一轮 5–8 对，词少也可以更少。
        </p>
        <div className="mt-6 flex-1">
          <PracticeSourcePicker value={source} onChange={chooseSource} mode="match" />
        </div>
      </div>
    )
  }

  if (pool.loading) {
    return (
      <div className="drill-shell mx-auto flex min-h-dvh w-full max-w-lg flex-col">
        {header('连线')}
        <div className="flex flex-1 items-center justify-center">
          <p className="text-sm text-zinc-400 dark:text-zinc-500">正在载入…</p>
        </div>
      </div>
    )
  }

  if (!batch || allPairs.length < 2) {
    return (
      <div className="drill-shell mx-auto flex min-h-dvh w-full max-w-lg flex-col">
        {header('连线')}
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            {courseMode
              ? '学过的词还不够做连线，先去完成前面的词课吧。'
              : pool.emptyHint || '可用词条不足 2 个，换一个词源试试。'}
          </p>
          {!courseMode && (
            <button type="button" className="btn btn-ghost" onClick={changeSource}>
              换词源
            </button>
          )}
          {onCourseComplete && (
            <button type="button" className="btn btn-gold" onClick={onCourseComplete}>
              完成本课
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={onExit}>
            返回
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="drill-shell mx-auto flex min-h-dvh w-full max-w-lg flex-col">
      {header(
        `连线 · 第 ${round + 1} 轮 · ${locked.size}/${batch.pairs.length}`,
        courseMode ? (
          <span className="w-8" />
        ) : (
          <button
            type="button"
            onClick={changeSource}
            className="cursor-pointer text-[11px] text-zinc-400 transition hover:text-zinc-700 dark:hover:text-zinc-200"
          >
            换词源
          </button>
        ),
      )}

      <p className="mt-3 text-center text-xs text-zinc-400 dark:text-zinc-500">
        {courseMode ? '课程词' : pool.label} · 先点一个德语词，再点它对应的释义
      </p>

      {complete ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <p className="text-lg font-semibold text-emerald-600 dark:text-emerald-400">本轮完成</p>
          <div className="flex gap-3">
            {onCourseComplete ? (
              <button type="button" className="btn btn-gold" onClick={onCourseComplete}>
                完成本课
              </button>
            ) : (
              <button type="button" className="btn btn-gold" onClick={nextRound}>
                下一轮
              </button>
            )}
            <button type="button" className="btn btn-ghost" onClick={onExit}>
              结束
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-6 grid flex-1 grid-cols-2 content-start gap-2">
          <div className="space-y-2">
            {batch.left.map((p) => (
              <motion.button
                type="button"
                key={p.id}
                layout
                onClick={() => tapWord(p.german)}
                className={`${cellCls(locked.has(p.german) ? 'locked' : selWord === p.german ? 'sel' : 'idle')} block w-full`}
              >
                {p.german}
              </motion.button>
            ))}
          </div>
          <div className="space-y-2">
            {batch.right.map((zh) => {
              const pairZh = batch.pairs.find((p) => p.zh === zh)
              const isLocked = pairZh ? locked.has(pairZh.german) : false
              return (
                <motion.button
                  type="button"
                  key={zh}
                  layout
                  onClick={() => tapZh(zh)}
                  className={`${cellCls(isLocked ? 'locked' : wrongZh === zh ? 'wrong' : 'idle')} block w-full`}
                >
                  {zh}
                </motion.button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

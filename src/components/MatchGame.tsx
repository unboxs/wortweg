import { useEffect, useRef, useState, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { Link2, X } from 'lucide-react'
import { useStore } from '../store'
import { addError, loadCourseProgress, saveCourseProgress } from '../lib/course-progress'
import { uniqueMatchPairs, makeMatchRound, gradeMatch, MATCH_LEFT_KEYS, MATCH_RIGHT_KEYS, matchKeySelection, type MatchRound } from '../lib/practice-games'
import { isTextInputTarget } from '../lib/drill-shortcuts'
import { playCorrectSound, playWrongSound } from '../lib/sound-fx'
import { usePracticePool, type PracticeSource } from '../hooks/usePracticePool'
import { useSpeech } from '../hooks/useSpeech'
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
  const { speak } = useSpeech()
  const speakWord = (text: string) => {
    void speak(text)
  }
  const courseMode = Boolean(fixedEntries)
  const [source, setSource] = useState<PracticeSource | null>(null)
  const [picking, setPicking] = useState(!courseMode)
  const pool = usePracticePool(courseMode ? null : source)
  const [round, setRound] = useState(0)
  const [batch, setBatch] = useState<MatchRound | null>(null)
  const [usedIds, setUsedIds] = useState<string[]>([])
  const [locked, setLocked] = useState<Set<string>>(new Set())
  const [sel, setSel] = useState<{ side: 'de' | 'zh'; value: string } | null>(null)
  const [wrongPair, setWrongPair] = useState<{ de: string; zh: string } | null>(null)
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
    setSel(null)
    setWrongPair(null)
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
    setSel(null)
    setWrongPair(null)
    setComplete(false)
  }

  // 双向选择：任一侧先点即选中，同侧换选/取消，对侧判定（与背单词测试连线一致）
  const pick = (side: 'de' | 'zh', value: string) => {
    if (complete || !batch) return
    const isLocked =
      side === 'de'
        ? locked.has(value)
        : locked.has(batch.pairs.find((p) => p.zh === value)?.german ?? '')
    if (isLocked) return
    // 选中德语侧即朗读（鼠标与键盘路径都经过这里）
    if (side === 'de') speakWord(value)
    if (!sel) {
      setSel({ side, value })
      return
    }
    if (sel.side === side) {
      setSel(sel.value === value ? null : { side, value })
      return
    }
    const german = side === 'de' ? value : sel.value
    const zh = side === 'zh' ? value : sel.value
    const result = gradeMatch(german, zh, batch.pairs)
    if (result === 'correct') {
      if (useStore.getState().settings.soundFx !== false) playCorrectSound()
      const willComplete = locked.size + 1 === batch.pairs.length
      setLocked((prev) => {
        const next = new Set(prev)
        next.add(german)
        return next
      })
      setSel(null)
      recordStudy(1)
      if (willComplete) setComplete(true)
    } else if (result === 'wrong') {
      if (useStore.getState().settings.soundFx !== false) playWrongSound()
      if (courseMode) {
        const pair = (fixedEntries ?? []).find((p) => p.german === german)
        if (pair?.id) {
          const next = addError(loadCourseProgress(), pair.id)
          saveCourseProgress(next)
        }
      }
      setWrongPair({ de: german, zh })
      window.setTimeout(
        () => setWrongPair((prev) => (prev && prev.de === german && prev.zh === zh ? null : prev)),
        550,
      )
      setSel(null)
    }
  }

  const pickRef = useRef(pick)
  pickRef.current = pick
  const batchRef = useRef(batch)
  batchRef.current = batch

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      if (isTextInputTarget(e.target)) return
      const b = batchRef.current
      if (!b) return
      const target = matchKeySelection(e.key, b.left.length, b.right.length)
      if (!target) return
      e.preventDefault()
      if (target.side === 'de') pickRef.current('de', b.left[target.index].german)
      else pickRef.current('zh', b.right[target.index])
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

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
        ? 'border-[#58cc02]/70 bg-duo-soft text-duo'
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
        <Link2 size={16} className="text-duo" />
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
          点任意一侧，再点另一侧配对。一轮 5–8 对，词少也可以更少。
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
        {courseMode ? '课程词' : pool.label} · 点任意一侧，再点另一侧配对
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
            {batch.left.map((p, i) => (
              <motion.button
                type="button"
                key={p.id}
                layout
                onClick={() => pick('de', p.german)}
                className={`${cellCls(locked.has(p.german) ? 'locked' : wrongPair?.de === p.german ? 'wrong' : sel?.side === 'de' && sel.value === p.german ? 'sel' : 'idle')} block w-full`}
              >
                <span className="shortcut-hint mr-2 inline-block min-w-5 rounded border border-zinc-300 px-1 text-center text-xs text-zinc-400 dark:border-white/20">
                  {MATCH_LEFT_KEYS[i] ?? ''}
                </span>
                {p.german}
              </motion.button>
            ))}
          </div>
          <div className="space-y-2">
            {batch.right.map((zh, i) => {
              const pairZh = batch.pairs.find((p) => p.zh === zh)
              const isLocked = pairZh ? locked.has(pairZh.german) : false
              return (
                <motion.button
                  type="button"
                  key={zh}
                  layout
                  onClick={() => pick('zh', zh)}
                  className={`${cellCls(isLocked ? 'locked' : wrongPair?.zh === zh ? 'wrong' : sel?.side === 'zh' && sel.value === zh ? 'sel' : 'idle')} block w-full`}
                >
                  <span className="shortcut-hint mr-2 inline-block min-w-5 rounded border border-zinc-300 px-1 text-center text-xs text-zinc-400 dark:border-white/20">
                    {(MATCH_RIGHT_KEYS[i] ?? '').toUpperCase()}
                  </span>
                  {zh}
                </motion.button>
              )
            })}
          </div>
        </div>
      )}
      {!complete ? (
        <p className="shortcut-hint mt-3 text-center text-[11px] text-zinc-400 dark:text-zinc-500">
          键盘：左侧 1–8 · 右侧 Q W E R T Z U I，依次选词配对
        </p>
      ) : null}
    </div>
  )
}

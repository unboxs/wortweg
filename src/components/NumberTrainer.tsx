import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Hash, Turtle, Volume2, X } from 'lucide-react'
import { useSpeech } from '../hooks/useSpeech'
import { speakSequence, stopSpeaking, unlockMobileSpeech } from '../lib/tts'
import { NUMBER_ANCHORS, NUMBER_RANGES, numberToGerman, type RangeId } from '../lib/numbers'
import {
  numberCoursePlan,
  numberCoursePosition,
  numberSpaceReplaysWhileTyping,
  numberWordMatch,
} from '../lib/number-drill'
import { useStore } from '../store'
import { useVisualViewportLock } from '../hooks/useVisualViewportLock'
import { capsuleChrome, type AudioUiState } from '../lib/teach-playback-ui'

/**
 * 数字训练：全屏 overlay；听音/数字串从进入手势开播；空格在输入框内可重播。
 */

type Drill = 'listen' | 'spell' | 'sequence' | 'table'

const DRILLS: { id: Drill; label: string }[] = [
  { id: 'listen', label: '听音辨数' },
  { id: 'spell', label: '看数写词' },
  { id: 'sequence', label: '数字串听力' },
  { id: 'table', label: '数字表' },
]

const rnd = (max: number) => Math.floor(Math.random() * (max + 1))

export default function NumberTrainer({
  onExit,
  initial,
  maxTasks,
  onCourseComplete,
  courseListenFirst = false,
}: {
  onExit: () => void
  initial?: { n: number; rangeId?: RangeId; drill?: Drill; alreadyPlaying?: boolean } | null
  maxTasks?: number
  onCourseComplete?: () => void
  /** 课程「数字训练」听力优先：固定 听音辨数 5 → 数字串 2 → 看数写词 1，隐藏自由切换 */
  courseListenFirst?: boolean
}) {
  const courseMode = Boolean(onCourseComplete)
  const planMode = courseMode && courseListenFirst
  const [freeDrill, setDrill] = useState<Drill>(
    initial?.drill && initial.drill !== 'table' ? initial.drill : 'listen',
  )
  const [rangeId, setRangeId] = useState<RangeId>(courseMode ? 'basic' : (initial?.rangeId ?? 'basic'))
  const [score, setScore] = useState({ ok: 0, total: 0 })
  const scoreRef = useRef(score)
  scoreRef.current = score
  /** 计划模式：当前屏幕上这题之前已完成的题数（只在进入下一题时推进，保留本题反馈） */
  const [presented, setPresented] = useState(0)
  const planPos = numberCoursePosition(presented)
  const drill: Drill = planMode ? planPos.drill : freeDrill
  const presentedRef = useRef(presented)
  presentedRef.current = presented
  const range = NUMBER_RANGES.find((r) => r.id === (courseMode ? 'basic' : rangeId))!
  const shellRef = useRef<HTMLDivElement>(null)
  useVisualViewportLock(shellRef, true)

  const onScore = (ok: boolean) => setScore((s) => ({ ok: s.ok + (ok ? 1 : 0), total: s.total + 1 }))
  /** 子练习进入下一题：按已计分题数决定所处阶段（重复调用不会多跳）。返回 true 表示下一题换了阶段。 */
  const onAdvance = (): boolean => {
    const completed = scoreRef.current.total
    const changesPhase =
      planMode && numberCoursePosition(completed).drill !== numberCoursePosition(presentedRef.current).drill
    presentedRef.current = completed
    setPresented(completed)
    return changesPhase
  }

  useEffect(() => () => stopSpeaking(), [])

  /** 计划模式换阶段时停掉上一阶段刚开播的下一题音频（避免听音辨数的音频串到数字串阶段） */
  const prevDrillRef = useRef(drill)
  useEffect(() => {
    if (prevDrillRef.current !== drill) {
      prevDrillRef.current = drill
      if (planMode) stopSpeaking()
    }
  }, [drill, planMode])

  const switchDrill = (next: Drill) => {
    stopSpeaking()
    setDrill(next)
  }

  return (
    <div ref={shellRef} className="drill-overlay">
      <div className="mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              stopSpeaking()
              onExit()
            }}
            className="cursor-pointer rounded-lg p-1.5 text-zinc-400 transition hover:text-zinc-700 dark:hover:text-zinc-200"
            aria-label="退出"
          >
            <X size={18} />
          </button>
          <div className="flex items-center gap-2 text-sm font-semibold text-zinc-600 dark:text-zinc-300">
            <Hash size={16} className="text-amber-500 dark:text-amber-300" />
            数字训练
          </div>
          <span className="text-xs tabular-nums text-zinc-400">
            {score.ok}/{score.total}
          </span>
        </div>

        {planMode ? (
          <NumberCoursePhaseBar presented={presented} />
        ) : (
        <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {(courseMode ? DRILLS.filter((d) => d.id !== 'table') : DRILLS).map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => switchDrill(d.id)}
              className={`chip justify-center border text-[12px] ${
                drill === d.id
                  ? 'border-amber-400/60 bg-amber-400/10 text-amber-600 dark:text-amber-300'
                  : 'border-zinc-200 text-zinc-500 dark:border-white/10 dark:text-zinc-400'
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>
        )}

        {drill !== 'table' && !courseMode && (
          <div className="mt-2 flex flex-wrap justify-center gap-1.5">
            {NUMBER_RANGES.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRangeId(r.id)}
                className={`chip border text-[11px] ${
                  rangeId === r.id
                    ? 'border-amber-400/60 bg-amber-400/10 text-amber-600 dark:text-amber-300'
                    : 'border-zinc-200 text-zinc-500 dark:border-white/10 dark:text-zinc-400'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        )}
        {courseMode && (
          <p className="mt-2 text-center text-[11px] text-zinc-400">
            {planMode
              ? '本课以听力为主：听音辨数 5 题 · 数字串听力 2 题 · 看数写词 1 题 · 锁定基础 0–20'
              : '本课锁定：基础 0–20'}
          </p>
        )}

        {onCourseComplete && (
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            {maxTasks ? (
              <span className="text-[11px] text-zinc-400">
                已练 {score.total} / {maxTasks} 题
                {score.total < maxTasks ? ' · 做完才能完成本课' : ''}
              </span>
            ) : null}
            {(!maxTasks || score.total >= maxTasks) && (
              <button
                type="button"
                className="btn btn-gold h-9"
                onClick={() => {
                  stopSpeaking()
                  onCourseComplete()
                }}
              >
                完成本课
              </button>
            )}
          </div>
        )}

        <div className="mt-5 flex-1">
          {drill === 'listen' && (
            <ListenDrill
              key={`l-${rangeId}`}
              max={range.max}
              onScore={onScore}
              onAdvance={onAdvance}
              seed={initial?.drill === 'listen' || !initial?.drill ? initial?.n : undefined}
              alreadyPlaying={Boolean(initial?.alreadyPlaying && (initial?.drill ?? 'listen') === 'listen')}
            />
          )}
          {drill === 'spell' && (
            <SpellDrill key={`s-${rangeId}`} max={range.max} onScore={onScore} onAdvance={onAdvance} />
          )}
          {drill === 'sequence' && (
            <SequenceDrill
              key={`q-${rangeId}`}
              max={range.max}
              onScore={onScore}
              onAdvance={onAdvance}
              autoStart={Boolean(initial?.alreadyPlaying && initial?.drill === 'sequence')}
            />
          )}
          {drill === 'table' && <TableDrill />}
        </div>
      </div>
    </div>
  )
}

/** 课程计划只读阶段指示：听力 3/5 → 数字串 1/2 → 写词 1/1（不可点击切换） */
function NumberCoursePhaseBar({ presented }: { presented: number }) {
  const plan = numberCoursePlan()
  const pos = numberCoursePosition(presented)
  return (
    <div
      className="mt-3 grid grid-cols-3 gap-1.5"
      role="list"
      aria-label={`本课阶段：${pos.text}`}
      data-testid="number-course-phases"
    >
      {plan.phases.map((p, i) => {
        const state = i < pos.phaseIndex ? 'done' : i === pos.phaseIndex ? 'current' : 'todo'
        const shown = state === 'done' ? p.count : state === 'current' ? pos.indexInPhase : 0
        return (
          <div
            key={p.drill}
            role="listitem"
            aria-current={state === 'current' ? 'step' : undefined}
            className={`chip justify-center border text-[12px] ${
              state === 'current'
                ? 'border-amber-400/60 bg-amber-400/10 text-amber-600 dark:text-amber-300'
                : state === 'done'
                  ? 'border-emerald-400/40 text-emerald-600 dark:text-emerald-300'
                  : 'border-zinc-200 text-zinc-400 dark:border-white/10'
            }`}
          >
            {state === 'done' ? '✓ ' : ''}
            {p.label} {shown}/{p.count}
          </div>
        )
      })}
    </div>
  )
}

function usePlayUi() {
  const [audioUi, setAudioUi] = useState<AudioUiState>({ mode: 'idle', phase: 'none' })
  const { speak } = useSpeech()
  const slowRate = useStore((s) => s.settings.slowRate)
  const playGen = useRef(0)

  const playTracked = async (text: string, slow = false) => {
    unlockMobileSpeech()
    const gen = ++playGen.current
    setAudioUi({ mode: 'loading', phase: slow ? 'slow' : 'normal' })
    // brief loading then playing — speak() itself drives global speechUi; local badge uses loading until first tick
    queueMicrotask(() => {
      if (playGen.current === gen) setAudioUi({ mode: 'playing', phase: slow ? 'slow' : 'normal' })
    })
    try {
      await speak(text, slow ? slowRate : undefined)
    } finally {
      if (playGen.current === gen) setAudioUi({ mode: 'idle', phase: 'none' })
    }
  }

  return { audioUi, playTracked, slowRate, speak }
}

function ListenDrill({
  max,
  onScore,
  onAdvance,
  seed,
  alreadyPlaying,
}: {
  max: number
  onScore: (ok: boolean) => void
  onAdvance?: () => boolean
  seed?: number
  alreadyPlaying?: boolean
}) {
  const { audioUi, playTracked } = usePlayUi()
  const [n, setN] = useState(() => (typeof seed === 'number' ? seed : rnd(max)))
  const [text, setText] = useState('')
  const [result, setResult] = useState<boolean | null>(null)
  const de = numberToGerman(n)
  const started = useRef(false)

  const next = () => {
    const v = rnd(max)
    setN(v)
    setText('')
    setResult(null)
    const changesPhase = onAdvance?.() ?? false
    if (!changesPhase) void playTracked(numberToGerman(v))
  }

  const submit = () => {
    if (result !== null) return
    const v = parseInt(text, 10)
    if (Number.isNaN(v)) return
    const ok = v === n
    setResult(ok)
    onScore(ok)
    if (ok) useStore.getState().recordStudy(1)
  }

  useEffect(() => {
    if (started.current) return
    started.current = true
    if (!alreadyPlaying) void playTracked(numberToGerman(n))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (result !== true) return
    const t = setTimeout(next, 1100)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== ' ') return
      if (!numberSpaceReplaysWhileTyping()) return
      e.preventDefault()
      void playTracked(de)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [de, playTracked])

  const normal = capsuleChrome(audioUi, 'normal', '重播')
  const slow = capsuleChrome(audioUi, 'slow', '慢速重播')

  return (
    <div className="flex flex-col items-center gap-4">
      <p className="text-center text-xs text-zinc-400">
        <span className="drill-mobile-hint">听数字，输入阿拉伯数字</span>
        <span className="drill-desktop-hint">输入听到的数字 · Enter 确认 · 空格 重播</span>
      </p>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onPointerDown={() => unlockMobileSpeech()}
          onClick={() => void playTracked(de)}
          className={`btn btn-gold relative h-14 w-14 rounded-full px-0 ${normal.glow ? 'transport-playing' : ''}`}
          aria-label={normal.ariaLabel}
          title={normal.ariaLabel}
        >
          <Volume2 size={22} />
          {normal.badge && <span className="teach-audio-badge" aria-hidden />}
        </button>
        <button
          type="button"
          onClick={() => void playTracked(de, true)}
          className={`btn btn-ghost relative h-11 ${slow.glow ? 'transport-playing' : ''}`}
          aria-label={slow.ariaLabel}
        >
          <Turtle size={15} /> 慢速
          {slow.badge && <span className="teach-audio-badge" aria-hidden />}
        </button>
      </div>
      <input
        autoFocus
        inputMode="numeric"
        className="input h-14 max-w-xs text-center text-3xl font-bold"
        style={{ fontSize: '24px' }}
        value={text}
        disabled={result !== null}
        onChange={(e) => setText(e.target.value.replace(/[^\d]/g, ''))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') submit()
          if (e.key === ' ') {
            e.preventDefault()
            void playTracked(de)
          }
        }}
        placeholder="?"
      />
      {result !== null && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="text-center">
          <div className={`text-2xl font-bold ${result ? 'text-emerald-500 dark:text-emerald-300' : 'text-red-500 dark:text-red-400'}`}>
            {result ? '✓ 正确' : `✗ 是 ${n}`}
          </div>
          <div className="mt-1 text-sm italic text-zinc-500 dark:text-zinc-400">{de}</div>
          <div className="mt-3 flex justify-center gap-2">
            <button type="button" className="btn btn-ghost h-10" onClick={() => void playTracked(de)}>
              再听一次
            </button>
            <button type="button" className="btn btn-gold h-10" onClick={next}>
              下一题
            </button>
          </div>
        </motion.div>
      )}
    </div>
  )
}

function SpellDrill({
  max,
  onScore,
  onAdvance,
}: {
  max: number
  onScore: (ok: boolean) => void
  onAdvance?: () => void
}) {
  const { speak } = useSpeech()
  const [n, setN] = useState(() => rnd(max))
  const [text, setText] = useState('')
  const [result, setResult] = useState<boolean | null>(null)
  const de = numberToGerman(n)

  const next = () => {
    setN(rnd(max))
    setText('')
    setResult(null)
    onAdvance?.()
  }

  const submit = () => {
    if (result !== null) return
    if (!text.trim()) return
    const ok = numberWordMatch(text, de)
    setResult(ok)
    onScore(ok)
    if (ok) useStore.getState().recordStudy(1)
    if (!ok) void speak(de)
  }

  useEffect(() => {
    if (result !== true) return
    const t = setTimeout(next, 1100)
    return () => clearTimeout(t)
  }, [result])

  return (
    <div className="flex flex-col items-center gap-4">
      <p className="text-center text-xs text-zinc-400">
        <span className="drill-mobile-hint">看数字，写出德语读法</span>
        <span className="drill-desktop-hint">写出德语读法（ä 可输 ae）· Enter 确认</span>
      </p>
      <motion.div key={n} initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-6xl font-bold tabular-nums">
        {n}
      </motion.div>
      <input
        autoFocus
        lang="de"
        autoCapitalize="none"
        spellCheck={false}
        className="input h-12 max-w-xs text-center font-mono text-lg"
        style={{ fontSize: '16px' }}
        value={text}
        disabled={result !== null}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && submit()}
        placeholder="zweiundvierzig"
      />
      {result !== null && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="text-center">
          <div className={`text-2xl font-bold ${result ? 'text-emerald-500 dark:text-emerald-300' : 'text-red-500 dark:text-red-400'}`}>
            {result ? '✓ 正确' : '✗ 正确拼写'}
          </div>
          <div className="mt-1 text-sm italic text-zinc-500 dark:text-zinc-400">{de}</div>
          <div className="mt-3 flex justify-center gap-2">
            <button type="button" className="btn btn-ghost h-10" onClick={() => void speak(de)}>
              播放
            </button>
            <button type="button" className="btn btn-gold h-10" onClick={next}>
              下一题
            </button>
          </div>
        </motion.div>
      )}
    </div>
  )
}

type SeqPhase = 'idle' | 'playing' | 'answering' | 'checked'

function SequenceDrill({
  max,
  onScore,
  onAdvance,
  autoStart,
}: {
  max: number
  onScore: (ok: boolean) => void
  onAdvance?: () => boolean
  autoStart?: boolean
}) {
  const settings = useStoreSettings()
  const [len, setLen] = useState(4)
  const [nums, setNums] = useState<number[]>(() => Array.from({ length: 4 }, () => rnd(Math.min(max, 20))))
  const [answers, setAnswers] = useState<string[]>(() => Array(4).fill(''))
  const [focus, setFocus] = useState(0)
  const [phase, setPhase] = useState<SeqPhase>('idle')
  const [audioUi, setAudioUi] = useState<AudioUiState>({ mode: 'idle', phase: 'none' })
  const playGen = useRef(0)

  const rebuild = (n = len) => {
    const next = Array.from({ length: n }, () => rnd(Math.min(max, max >= 100 ? 99 : max)))
    setNums(next)
    setAnswers(Array(n).fill(''))
    setFocus(0)
    setPhase('idle')
    return next
  }

  const playSeq = async (list: number[]) => {
    unlockMobileSpeech()
    const gen = ++playGen.current
    stopSpeaking()
    setPhase('playing')
    setAudioUi({ mode: 'loading', phase: 'normal' })
    const words = list.map(numberToGerman)
    try {
      await speakSequence(words, {
        rate: settings.rate,
        voiceURI: settings.voiceURI,
        gapMs: 550,
        onIndex: () => {
          if (playGen.current !== gen) return
          setAudioUi({ mode: 'playing', phase: 'normal' })
        },
      })
    } finally {
      if (playGen.current === gen) {
        setAudioUi({ mode: 'idle', phase: 'none' })
        setPhase('answering')
      }
    }
  }

  useEffect(() => {
    if (autoStart) void playSeq(nums)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => () => {
    playGen.current++
    stopSpeaking()
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== ' ') return
      e.preventDefault()
      void playSeq(nums)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [nums, settings])

  const check = () => {
    const ok = answers.every((a, i) => parseInt(a, 10) === nums[i])
    setPhase('checked')
    onScore(ok)
    if (ok) useStore.getState().recordStudy(1)
  }

  const next = () => {
    const list = rebuild(len)
    const changesPhase = onAdvance?.() ?? false
    if (!changesPhase) void playSeq(list)
  }

  const normal = capsuleChrome(audioUi, 'normal', '重播数字串')

  return (
    <div className="flex flex-col items-center gap-4">
      <p className="text-center text-xs text-zinc-400">
        <span className="drill-mobile-hint">听一串数字，按格填写</span>
        <span className="drill-desktop-hint">空格重播 · 填完后确认</span>
      </p>
      <div className="flex flex-wrap justify-center gap-1.5">
        {[3, 4, 5, 6].map((n) => (
          <button
            key={n}
            type="button"
            className={`chip border ${len === n ? 'border-amber-400/60 bg-amber-400/10 text-amber-600 dark:text-amber-300' : 'border-zinc-200 text-zinc-500 dark:border-white/10 dark:text-zinc-400'}`}
            onClick={() => {
              setLen(n)
              rebuild(n)
            }}
          >
            {n} 个
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => void playSeq(nums)}
        className={`btn btn-gold relative h-12 px-5 ${normal.glow ? 'transport-playing' : ''}`}
        aria-label={normal.ariaLabel}
        title={normal.ariaLabel}
      >
        <Volume2 size={18} /> {phase === 'idle' ? '开始播放' : '重播'}
        {normal.badge && <span className="teach-audio-badge" aria-hidden />}
      </button>
      <div className="flex flex-wrap justify-center gap-2">
        {nums.map((_, i) => (
          <input
            key={i}
            inputMode="numeric"
            className={`input h-14 w-14 text-center text-xl font-bold ${focus === i ? 'border-amber-400' : ''}`}
            style={{ fontSize: '18px' }}
            value={answers[i]}
            disabled={phase === 'playing' || phase === 'checked'}
            onFocus={() => setFocus(i)}
            onChange={(e) => {
              const v = e.target.value.replace(/[^\d]/g, '').slice(0, 2)
              setAnswers((prev) => {
                const next = [...prev]
                next[i] = v
                return next
              })
              if (v.length >= 1 && i < nums.length - 1) setFocus(i + 1)
            }}
            onKeyDown={(e) => {
              if (e.key === ' ') {
                e.preventDefault()
                void playSeq(nums)
              }
              if (e.key === 'Enter' && answers.every((a) => a !== '')) check()
            }}
            placeholder={String(i + 1)}
          />
        ))}
      </div>
      {phase === 'answering' && (
        <button type="button" className="btn btn-gold h-11" disabled={answers.some((a) => a === '')} onClick={check}>
          确认
        </button>
      )}
      {phase === 'checked' && (
        <div className="text-center">
          <p className="text-lg font-semibold">
            {answers.every((a, i) => parseInt(a, 10) === nums[i]) ? '✓ 正确' : `答案：${nums.join(' · ')}`}
          </p>
          <div className="mt-3 flex justify-center gap-2">
            <button type="button" className="btn btn-ghost h-10" onClick={() => void playSeq(nums)}>
              再听一次
            </button>
            <button type="button" className="btn btn-gold h-10" onClick={next}>
              下一题
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function TableDrill() {
  const { speak } = useSpeech()
  const [ask, setAsk] = useState('')
  const askN = parseInt(ask, 10)
  const askDe = Number.isInteger(askN) && askN >= 0 && askN <= 9999 ? numberToGerman(askN) : ''

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="grid w-full max-w-lg grid-cols-2 gap-2 sm:grid-cols-3">
        {NUMBER_ANCHORS.map((a) => (
          <button
            key={a.value}
            type="button"
            onClick={() => speak(a.de)}
            className="card flex flex-col items-start gap-0.5 p-3 text-left transition hover:border-amber-400/50"
          >
            <span className="text-lg font-bold tabular-nums">{a.value}</span>
            <span className="font-mono text-sm">{a.de}</span>
            <span className="text-[10px] text-zinc-400">{a.ipa}</span>
          </button>
        ))}
      </div>
      <div className="card w-full max-w-md p-4">
        <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-zinc-500 dark:text-zinc-400">
          <Hash size={15} className="text-amber-500 dark:text-amber-300" /> 查号器（0–9999）
        </div>
        <div className="flex gap-2">
          <input
            inputMode="numeric"
            className="input h-11"
            style={{ fontSize: '16px' }}
            value={ask}
            onChange={(e) => setAsk(e.target.value.replace(/[^\d]/g, ''))}
            placeholder="例如 121"
          />
          <button type="button" className="btn btn-gold h-11" disabled={!askDe} onClick={() => speak(askDe)}>
            <Volume2 size={15} />
          </button>
        </div>
        <div className="mt-3 min-h-6 break-all text-center font-mono text-lg italic text-zinc-600 dark:text-zinc-300">
          {askDe || <span className="text-xs not-italic text-zinc-400">0 – 9999</span>}
        </div>
      </div>
    </div>
  )
}

function useStoreSettings() {
  const rate = useStore((s) => s.settings.rate)
  const voiceURI = useStore((s) => s.settings.voiceURI)
  return useMemo(() => ({ rate, voiceURI }), [rate, voiceURI])
}

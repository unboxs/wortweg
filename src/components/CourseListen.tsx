import { useCallback, useEffect, useRef, useState } from 'react'
import { Turtle, Volume2 } from 'lucide-react'
import type { ListenLine, ListenPiece, ListenQuestion } from '../data/courses/types'
import { capsuleChrome } from '../lib/teach-playback-ui'
import { unlockMobileSpeech } from '../lib/tts'
import type { AudioUiState } from '../lib/teach-playback-ui'

export type ListenMidSnap = {
  listenPieceIdx: number
  listenPhase: 'audio' | 'quiz'
  listenQuestionIdx: number
}

type SpeakFn = (text: string, rate?: number) => Promise<void> | void

type Shared = {
  speak: SpeakFn
  stop: () => void
  speechUi: AudioUiState
  slowRate: number
  onWrong: (questionId: string) => void
  onProgress?: (snap: ListenMidSnap) => void
}

type PiecesProps = Shared & {
  mode: 'pieces'
  pieces: ListenPiece[]
  onComplete: () => void
  initialPieceIdx?: number
  initialPhase?: 'audio' | 'quiz'
  initialQuestionIdx?: number
  /** CTA after last podcast quiz */
  completeLabel?: string
}

type SceneProps = Shared & {
  mode: 'scene'
  questions: ListenQuestion[]
  lines: ListenLine[]
  onComplete: () => void
  subtitle?: string
}

export type CourseListenProps = PiecesProps | SceneProps

/**
 * 听一听：词课小故事/小播客，或场景对话听力选择题。
 * 复用 useSpeech / capsuleChrome；无跟读。
 */
export default function CourseListen(props: CourseListenProps) {
  if (props.mode === 'scene') {
    return <SceneListenQuiz {...props} />
  }
  return <PiecesListen {...props} />
}

function PiecesListen(props: PiecesProps) {
  const {
    pieces,
    speak,
    stop,
    speechUi,
    slowRate,
    onWrong,
    onComplete,
    onProgress,
    initialPieceIdx = 0,
    initialPhase = 'audio',
    initialQuestionIdx = 0,
    completeLabel = '去练习',
  } = props

  const [pieceIdx, setPieceIdx] = useState(
    Math.min(Math.max(0, initialPieceIdx), Math.max(0, pieces.length - 1)),
  )
  const [phase, setPhase] = useState<'audio' | 'quiz'>(initialPhase)
  const [questionIdx, setQuestionIdx] = useState(initialQuestionIdx)
  const piece = pieces[pieceIdx]

  const emit = useCallback(
    (next: ListenMidSnap) => {
      onProgress?.(next)
    },
    [onProgress],
  )

  const goQuiz = () => {
    setPhase('quiz')
    setQuestionIdx(0)
    emit({ listenPieceIdx: pieceIdx, listenPhase: 'quiz', listenQuestionIdx: 0 })
  }

  const afterQuizDone = () => {
    if (pieceIdx + 1 < pieces.length) {
      const nextIdx = pieceIdx + 1
      setPieceIdx(nextIdx)
      setPhase('audio')
      setQuestionIdx(0)
      emit({ listenPieceIdx: nextIdx, listenPhase: 'audio', listenQuestionIdx: 0 })
      return
    }
    onComplete()
  }

  if (!piece) return null

  if (phase === 'quiz') {
    return (
      <ListenQuizBlock
        title="听一听"
        subtitle={
          piece.kind === 'story'
            ? `小故事 · ${piece.titleZh}`
            : `小播客 · ${piece.titleZh}`
        }
        questions={piece.questions}
        lines={piece.lines}
        startIndex={questionIdx}
        speak={speak}
        stop={stop}
        speechUi={speechUi}
        slowRate={slowRate}
        onWrong={onWrong}
        onQuestionChange={(qi) => {
          setQuestionIdx(qi)
          emit({ listenPieceIdx: pieceIdx, listenPhase: 'quiz', listenQuestionIdx: qi })
        }}
        onAllDone={afterQuizDone}
        doneLabel={pieceIdx + 1 >= pieces.length ? completeLabel : '下一则'}
        requirePlayAllFirst={false}
        showTranscriptDefault={false}
      />
    )
  }

  return (
    <ListenAudioBlock
      badge={piece.kind === 'story' ? '小故事' : '小播客'}
      titleDe={piece.titleDe}
      titleZh={piece.titleZh}
      hookZh={piece.hookZh}
      extraWords={piece.extraWords}
      lines={piece.lines}
      speak={speak}
      stop={stop}
      speechUi={speechUi}
      slowRate={slowRate}
      onHeard={goQuiz}
      onSkipAfterFail={goQuiz}
    />
  )
}

function SceneListenQuiz(props: SceneProps) {
  const {
    questions,
    lines,
    speak,
    stop,
    speechUi,
    slowRate,
    onWrong,
    onComplete,
    subtitle = '听完刚才的对话，选一选',
  } = props

  return (
    <ListenQuizBlock
      title="听一听"
      subtitle={subtitle}
      questions={questions}
      lines={lines}
      startIndex={0}
      speak={speak}
      stop={stop}
      speechUi={speechUi}
      slowRate={slowRate}
      onWrong={onWrong}
      onAllDone={onComplete}
      doneLabel="看看这些词"
      requirePlayAllFirst
      showTranscriptDefault={false}
      allowReplayAlways
    />
  )
}

function ListenAudioBlock({
  badge,
  titleDe,
  titleZh,
  hookZh,
  extraWords,
  lines,
  speak,
  stop,
  speechUi,
  slowRate,
  onHeard,
  onSkipAfterFail,
}: {
  badge: string
  titleDe: string
  titleZh: string
  hookZh: string
  extraWords?: { de: string; zh: string }[]
  lines: ListenLine[]
  speak: SpeakFn
  stop: () => void
  speechUi: AudioUiState
  slowRate: number
  onHeard: () => void
  onSkipAfterFail: () => void
}) {
  const [showText, setShowText] = useState(false)
  const [activeLineId, setActiveLineId] = useState<string | null>(null)
  const [activePass, setActivePass] = useState<'normal' | 'slow' | 'all' | null>(null)
  const [heardOnce, setHeardOnce] = useState(false)
  const [playAttempted, setPlayAttempted] = useState(false)
  const [playFailed, setPlayFailed] = useState(false)
  const playToken = useRef(0)

  const clearPlay = useCallback(() => {
    playToken.current += 1
    setActiveLineId(null)
    setActivePass(null)
    stop()
  }, [stop])

  useEffect(() => () => clearPlay(), [clearPlay])

  const playLine = async (line: ListenLine, pass: 'normal' | 'slow') => {
    unlockMobileSpeech()
    const token = ++playToken.current
    setActiveLineId(line.id)
    setActivePass(pass)
    setPlayAttempted(true)
    try {
      await Promise.resolve(speak(line.de, pass === 'slow' ? slowRate : undefined))
    } catch {
      setPlayFailed(true)
    } finally {
      if (playToken.current === token) {
        setActiveLineId(null)
        setActivePass(null)
      }
    }
  }

  const playAll = async () => {
    unlockMobileSpeech()
    const token = ++playToken.current
    setActivePass('all')
    setPlayAttempted(true)
    let failed = false
    try {
      for (const line of lines) {
        if (playToken.current !== token) return
        setActiveLineId(line.id)
        try {
          await Promise.resolve(speak(line.de))
        } catch {
          failed = true
          break
        }
      }
    } finally {
      if (playToken.current === token) {
        setActiveLineId(null)
        setActivePass(null)
        if (failed) setPlayFailed(true)
        else {
          setHeardOnce(true)
          setPlayFailed(false)
        }
      }
    }
  }

  const lineChrome = (lineId: string, pass: 'normal' | 'slow') => {
    const owns = activeLineId === lineId && activePass === pass
    const state = owns ? speechUi : { mode: 'idle' as const, phase: 'none' as const }
    return capsuleChrome(state, pass, pass === 'normal' ? '常速' : '慢速')
  }

  const allChrome = capsuleChrome(
    activePass === 'all' ? speechUi : { mode: 'idle', phase: 'none' },
    'normal',
    '播放全部',
  )

  return (
    <section className="flex flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-200">
          {badge}
        </span>
        <h2 className="text-lg font-semibold">听一听</h2>
      </div>
      <p className="mt-1 text-base font-medium" lang="de">
        {titleDe}
        <span className="ml-2 text-sm font-normal text-zinc-500">· {titleZh}</span>
      </p>
      <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">{hookZh}</p>

      {extraWords && extraWords.length > 0 && (
        <div className="mt-3">
          <div className="text-[11px] font-medium text-zinc-400">本段新词</div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {extraWords.map((w) => (
              <span
                key={`${w.de}|${w.zh}`}
                className="rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] dark:border-zinc-700 dark:bg-zinc-900"
              >
                <span lang="de" className="font-medium">
                  {w.de}
                </span>
                <span className="text-zinc-400"> · {w.zh}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={`btn btn-gold h-10 ${allChrome.glow ? 'transport-playing' : ''}`}
          aria-label={allChrome.ariaLabel}
          title={allChrome.ariaLabel}
          onPointerDown={() => unlockMobileSpeech()}
          onClick={() => void playAll()}
        >
          <Volume2 size={15} /> 播放全部
          {allChrome.badge && <span className="teach-audio-badge" aria-hidden />}
        </button>
        <button type="button" className="btn btn-ghost h-10" onClick={clearPlay}>
          停止
        </button>
        <button
          type="button"
          className="btn btn-ghost h-10"
          onClick={() => setShowText((v) => !v)}
        >
          {showText ? '隐藏文本' : '显示文本'}
        </button>
      </div>

      <ul className="mt-5 space-y-3">
        {lines.map((line) => {
          const normal = lineChrome(line.id, 'normal')
          const slow = lineChrome(line.id, 'slow')
          const speaker = line.speaker || '旁白'
          return (
            <li
              key={line.id}
              className={`card p-4 ${activeLineId === line.id ? 'ring-1 ring-amber-400/60' : ''}`}
            >
              <div className="text-[11px] font-medium text-amber-600 dark:text-amber-300">{speaker}</div>
              {showText ? (
                <>
                  <p
                    lang="de"
                    className={`mt-1 text-base font-medium leading-relaxed ${
                      activeLineId === line.id ? 'example-playing' : 'text-zinc-800 dark:text-zinc-100'
                    }`}
                  >
                    {line.de}
                  </p>
                  {line.zh ? (
                    <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{line.zh}</p>
                  ) : null}
                </>
              ) : (
                <p className="mt-2 text-sm text-zinc-400">（文本已隐藏 · 先听）</p>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className={`teach-capsule !min-w-0 px-3 ${normal.glow ? 'transport-playing' : ''}`}
                  aria-label={normal.ariaLabel}
                  title={normal.ariaLabel}
                  onPointerDown={() => unlockMobileSpeech()}
                  onClick={() => void playLine(line, 'normal')}
                >
                  <Volume2 size={14} /> 常速
                  {normal.badge && <span className="teach-audio-badge" aria-hidden />}
                </button>
                <button
                  type="button"
                  className={`teach-capsule !min-w-0 px-3 ${slow.glow ? 'transport-playing' : ''}`}
                  aria-label={slow.ariaLabel}
                  title={slow.ariaLabel}
                  onPointerDown={() => unlockMobileSpeech()}
                  onClick={() => void playLine(line, 'slow')}
                >
                  <Turtle size={14} /> 慢速
                  {slow.badge && <span className="teach-audio-badge" aria-hidden />}
                </button>
              </div>
            </li>
          )
        })}
      </ul>

      <div className="mt-6">
        {heardOnce ? (
          <button type="button" className="btn btn-gold w-full" onClick={() => { clearPlay(); onHeard() }}>
            听完后回答
          </button>
        ) : playFailed && playAttempted ? (
          <button type="button" className="btn btn-gold w-full" onClick={() => { clearPlay(); onSkipAfterFail() }}>
            先做题
          </button>
        ) : (
          <button type="button" className="btn btn-ghost w-full cursor-not-allowed opacity-60" disabled>
            先听一遍
          </button>
        )}
      </div>
    </section>
  )
}

function ListenQuizBlock({
  title,
  subtitle,
  questions,
  lines,
  startIndex = 0,
  speak,
  stop,
  speechUi,
  slowRate,
  onWrong,
  onQuestionChange,
  onAllDone,
  doneLabel,
  requirePlayAllFirst,
  showTranscriptDefault,
  allowReplayAlways,
}: {
  title: string
  subtitle: string
  questions: ListenQuestion[]
  lines: ListenLine[]
  startIndex?: number
  speak: SpeakFn
  stop: () => void
  speechUi: AudioUiState
  slowRate: number
  onWrong: (questionId: string) => void
  onQuestionChange?: (idx: number) => void
  onAllDone: () => void
  doneLabel: string
  requirePlayAllFirst: boolean
  showTranscriptDefault: boolean
  allowReplayAlways?: boolean
}) {
  const [index, setIndex] = useState(Math.min(startIndex, Math.max(0, questions.length - 1)))
  const [picked, setPicked] = useState<string | null>(null)
  const [status, setStatus] = useState<'idle' | 'correct' | 'wrong'>('idle')
  const [showText, setShowText] = useState(showTranscriptDefault)
  const [heardOnce, setHeardOnce] = useState(!requirePlayAllFirst)
  const [playAttempted, setPlayAttempted] = useState(!requirePlayAllFirst)
  const [playFailed, setPlayFailed] = useState(false)
  const [activeLineId, setActiveLineId] = useState<string | null>(null)
  const [activePass, setActivePass] = useState<'normal' | 'slow' | 'all' | null>(null)
  const playToken = useRef(0)
  const current = questions[index]

  const clearPlay = useCallback(() => {
    playToken.current += 1
    setActiveLineId(null)
    setActivePass(null)
    stop()
  }, [stop])

  useEffect(() => () => clearPlay(), [clearPlay])

  useEffect(() => {
    setPicked(null)
    setStatus('idle')
    clearPlay()
  }, [index, clearPlay])

  const playLine = async (line: ListenLine, pass: 'normal' | 'slow') => {
    unlockMobileSpeech()
    const token = ++playToken.current
    setActiveLineId(line.id)
    setActivePass(pass)
    setPlayAttempted(true)
    try {
      await Promise.resolve(speak(line.de, pass === 'slow' ? slowRate : undefined))
    } catch {
      setPlayFailed(true)
    } finally {
      if (playToken.current === token) {
        setActiveLineId(null)
        setActivePass(null)
      }
    }
  }

  const playAll = async () => {
    unlockMobileSpeech()
    const token = ++playToken.current
    setActivePass('all')
    setPlayAttempted(true)
    let failed = false
    try {
      for (const line of lines) {
        if (playToken.current !== token) return
        setActiveLineId(line.id)
        try {
          await Promise.resolve(speak(line.de))
        } catch {
          failed = true
          break
        }
      }
    } finally {
      if (playToken.current === token) {
        setActiveLineId(null)
        setActivePass(null)
        if (failed) setPlayFailed(true)
        else {
          setHeardOnce(true)
          setPlayFailed(false)
        }
      }
    }
  }

  const lineChrome = (lineId: string, pass: 'normal' | 'slow') => {
    const owns = activeLineId === lineId && activePass === pass
    const state = owns ? speechUi : { mode: 'idle' as const, phase: 'none' as const }
    return capsuleChrome(state, pass, pass === 'normal' ? '常速' : '慢速')
  }

  const allChrome = capsuleChrome(
    activePass === 'all' ? speechUi : { mode: 'idle', phase: 'none' },
    'normal',
    '播放全部',
  )

  void allowReplayAlways
  const canAnswer =
    !requirePlayAllFirst || heardOnce || (playFailed && playAttempted)

  const pick = (optId: string) => {
    if (!canAnswer || status !== 'idle' || !current) return
    setPicked(optId)
    const ok = optId === current.answerId
    setStatus(ok ? 'correct' : 'wrong')
    if (!ok) onWrong(current.id)
  }

  const next = () => {
    clearPlay()
    if (index + 1 >= questions.length) {
      onAllDone()
      return
    }
    const ni = index + 1
    setIndex(ni)
    onQuestionChange?.(ni)
  }

  if (!current) return null

  return (
    <section className="flex flex-1 flex-col">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{subtitle}</p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={`btn btn-gold h-10 ${allChrome.glow ? 'transport-playing' : ''}`}
          aria-label={allChrome.ariaLabel}
          onPointerDown={() => unlockMobileSpeech()}
          onClick={() => void playAll()}
        >
          <Volume2 size={15} /> 播放全部
          {allChrome.badge && <span className="teach-audio-badge" aria-hidden />}
        </button>
        <button type="button" className="btn btn-ghost h-10" onClick={clearPlay}>
          停止
        </button>
        <button type="button" className="btn btn-ghost h-10" onClick={() => setShowText((v) => !v)}>
          {showText ? '隐藏文本' : '显示文本'}
        </button>
      </div>

      {showText && (
        <ul className="mt-4 max-h-48 space-y-2 overflow-y-auto">
          {lines.map((line) => (
            <li key={line.id} className="rounded-xl border border-zinc-200 px-3 py-2 text-sm dark:border-zinc-700">
              <div className="text-[11px] text-amber-600 dark:text-amber-300">{line.speaker || '旁白'}</div>
              <p lang="de" className={activeLineId === line.id ? 'example-playing font-medium' : 'font-medium'}>
                {line.de}
              </p>
              {line.zh ? <p className="text-zinc-500">{line.zh}</p> : null}
            </li>
          ))}
        </ul>
      )}

      {!showText && (
        <ul className="mt-3 space-y-1.5">
          {lines.map((line) => {
            const normal = lineChrome(line.id, 'normal')
            return (
              <li key={line.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="text-[11px] text-amber-600 dark:text-amber-300">{line.speaker || '旁白'}</span>
                <button
                  type="button"
                  className={`teach-capsule !min-w-0 px-2.5 py-1 ${normal.glow ? 'transport-playing' : ''}`}
                  onPointerDown={() => unlockMobileSpeech()}
                  onClick={() => void playLine(line, 'normal')}
                >
                  <Volume2 size={12} /> 常速
                  {normal.badge && <span className="teach-audio-badge" aria-hidden />}
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {!canAnswer ? (
        <div className="mt-6">
          {playFailed && playAttempted ? (
            <button type="button" className="btn btn-gold w-full" onClick={() => setHeardOnce(true)}>
              先做题
            </button>
          ) : (
            <p className="text-center text-sm text-zinc-500">先听一遍</p>
          )}
        </div>
      ) : (
        <div className="card mt-5 p-5">
          <p className="text-xs text-zinc-400">
            第 {index + 1} / {questions.length} 题
          </p>
          <p className="mt-2 text-base font-medium leading-relaxed">{current.promptZh}</p>
          <div className="mt-4 flex flex-col gap-2">
            {current.options.map((opt) => {
              const selected = picked === opt.id
              let cls =
                'btn btn-ghost w-full justify-start px-4 py-3 text-left whitespace-normal h-auto min-h-11'
              if (status !== 'idle' && selected && status === 'correct') {
                cls =
                  'btn w-full justify-start px-4 py-3 text-left whitespace-normal h-auto min-h-11 border-emerald-400 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200'
              } else if (status !== 'idle' && selected && status === 'wrong') {
                cls =
                  'btn w-full justify-start px-4 py-3 text-left whitespace-normal h-auto min-h-11 border-rose-400 bg-rose-50 text-rose-800 dark:bg-rose-500/15 dark:text-rose-200'
              } else if (status !== 'idle' && opt.id === current.answerId) {
                cls =
                  'btn w-full justify-start px-4 py-3 text-left whitespace-normal h-auto min-h-11 border-emerald-300/80 bg-emerald-50/60 dark:bg-emerald-500/10'
              }
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={cls}
                  disabled={status !== 'idle'}
                  onClick={() => pick(opt.id)}
                >
                  <span className="mr-2 text-xs font-semibold text-zinc-400">{opt.id.toUpperCase()}.</span>
                  {opt.text}
                </button>
              )
            })}
          </div>

          {status === 'correct' && (
            <div className="mt-4 text-center">
              <p className="text-sm font-medium text-emerald-600 dark:text-emerald-300">正确</p>
              <button type="button" className="btn btn-gold mt-3" onClick={next}>
                {index + 1 >= questions.length ? doneLabel : '下一题'}
              </button>
            </div>
          )}
          {status === 'wrong' && (
            <div className="mt-4 text-center">
              <p className="text-sm font-medium text-rose-600 dark:text-rose-300">不对，再听一听也可以</p>
              <p className="mt-1 text-xs text-zinc-500">已记入错题本</p>
              <button type="button" className="btn btn-gold mt-3" onClick={next}>
                {index + 1 >= questions.length ? doneLabel : '下一题'}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

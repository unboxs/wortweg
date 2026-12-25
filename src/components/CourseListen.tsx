import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Square, Turtle, Volume2 } from 'lucide-react'
import type { ListenLine, ListenPiece, ListenQuestion } from '../data/courses/types'
import {
  canGoToQuiz,
  layoutForPiece,
  nextAudioCta,
  revealedLines,
  speakersInOrderFromLines,
} from '../lib/course-listen-ui'
import { capsuleChrome, type AudioUiState } from '../lib/teach-playback-ui'
import { unlockMobileSpeech } from '../lib/tts'
import {
  WRONG_ERROR_BOOK_SHORT,
  courseWrongHaptic,
  listenQuizWrongExtra,
  mcWrongHint,
} from '../lib/course-feedback'
import { courseCorrectDelayMs, courseVerdictCta } from '../lib/course-verdict'
import CharacterAvatar from './CharacterAvatar'
import { characterForSpeaker, displayNameForResolve } from '../data/characters'

export type ListenMidSnap = {
  listenPieceIdx: number
  listenPhase: 'audio' | 'quiz'
  listenQuestionIdx: number
  listenLineIdx?: number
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
  initialLineIdx?: number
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

export default function CourseListen(props: CourseListenProps) {
  if (props.mode === 'scene') return <SceneListenQuiz {...props} />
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
    initialLineIdx = -1,
    completeLabel = '去练习',
  } = props

  const [pieceIdx, setPieceIdx] = useState(
    Math.min(Math.max(0, initialPieceIdx), Math.max(0, pieces.length - 1)),
  )
  const [phase, setPhase] = useState<'audio' | 'quiz'>(initialPhase)
  const [questionIdx, setQuestionIdx] = useState(initialQuestionIdx)
  const [lineIdx, setLineIdx] = useState(
    typeof initialLineIdx === 'number' ? initialLineIdx : -1,
  )
  const piece = pieces[pieceIdx]

  const emit = useCallback(
    (next: ListenMidSnap) => onProgress?.(next),
    [onProgress],
  )

  const goQuiz = () => {
    setPhase('quiz')
    setQuestionIdx(0)
    emit({
      listenPieceIdx: pieceIdx,
      listenPhase: 'quiz',
      listenQuestionIdx: 0,
      listenLineIdx: lineIdx,
    })
  }

  const afterQuizDone = () => {
    if (pieceIdx + 1 < pieces.length) {
      const nextIdx = pieceIdx + 1
      setPieceIdx(nextIdx)
      setPhase('audio')
      setQuestionIdx(0)
      setLineIdx(-1)
      emit({
        listenPieceIdx: nextIdx,
        listenPhase: 'audio',
        listenQuestionIdx: 0,
        listenLineIdx: -1,
      })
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
          piece.kind === 'story' ? `小故事 · ${piece.titleZh}` : `小播客 · ${piece.titleZh}`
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
          emit({
            listenPieceIdx: pieceIdx,
            listenPhase: 'quiz',
            listenQuestionIdx: qi,
            listenLineIdx: lineIdx,
          })
        }}
        onAllDone={afterQuizDone}
        doneLabel={pieceIdx + 1 >= pieces.length ? completeLabel : '下一则'}
        requirePlayAllFirst={false}
        showTranscriptDefault={false}
      />
    )
  }

  return (
    <ListenAudioSequential
      piece={piece}
      lineIdx={lineIdx}
      setLineIdx={(idx) => {
        setLineIdx(idx)
        emit({
          listenPieceIdx: pieceIdx,
          listenPhase: 'audio',
          listenQuestionIdx: questionIdx,
          listenLineIdx: idx,
        })
      }}
      speak={speak}
      stop={stop}
      speechUi={speechUi}
      slowRate={slowRate}
      onHeard={goQuiz}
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
    />
  )
}

function ListenAudioSequential({
  piece,
  lineIdx,
  setLineIdx,
  speak,
  stop,
  speechUi,
  slowRate,
  onHeard,
}: {
  piece: ListenPiece
  lineIdx: number
  setLineIdx: (idx: number) => void
  speak: SpeakFn
  stop: () => void
  speechUi: AudioUiState
  slowRate: number
  onHeard: () => void
}) {
  const lines = piece.lines
  const speakers = useMemo(() => speakersInOrderFromLines(lines), [lines])
  const visible = revealedLines(lines, lineIdx)
  const [activeLineId, setActiveLineId] = useState<string | null>(null)
  const [activePass, setActivePass] = useState<'normal' | 'slow' | null>(null)
  const [lastPlayAttempted, setLastPlayAttempted] = useState(false)
  const [playFailed, setPlayFailed] = useState(false)
  const playToken = useRef(0)
  const seenBios = useRef(new Set<string>())
  const scriptRef = useRef<HTMLDivElement | null>(null)
  const latestRef = useRef<HTMLDivElement | null>(null)

  const clearPlay = useCallback(() => {
    playToken.current += 1
    setActiveLineId(null)
    setActivePass(null)
    stop()
  }, [stop])

  useEffect(() => () => clearPlay(), [clearPlay])

  useEffect(() => {
    seenBios.current = new Set()
  }, [piece.id])

  useEffect(() => {
    latestRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [lineIdx])

  const playLine = async (line: ListenLine, pass: 'normal' | 'slow') => {
    unlockMobileSpeech()
    const token = ++playToken.current
    setActiveLineId(line.id)
    setActivePass(pass)
    let failed = false
    try {
      await Promise.resolve(speak(line.de, pass === 'slow' ? slowRate : undefined))
    } catch {
      failed = true
      setPlayFailed(true)
    } finally {
      if (playToken.current === token) {
        setActiveLineId(null)
        setActivePass(null)
        const isLast = lines[lines.length - 1]?.id === line.id
        if (isLast) {
          setLastPlayAttempted(true)
          if (!failed) setPlayFailed(false)
        }
      }
    }
  }

  const revealAndPlay = async (nextIdx: number) => {
    clearPlay()
    setLineIdx(nextIdx)
    const line = lines[nextIdx]
    if (!line) return
    // allow DOM to paint the new line before speaking
    await new Promise((r) => requestAnimationFrame(() => r(null)))
    await playLine(line, 'normal')
  }

  const cta = nextAudioCta(lineIdx, lines.length)
  const quizReady = canGoToQuiz({
    revealedIdx: lineIdx,
    lineCount: lines.length,
    lastPlayAttempted: lastPlayAttempted || playFailed,
  })

  const lineChrome = (lineId: string, pass: 'normal' | 'slow') => {
    const owns = activeLineId === lineId && activePass === pass
    const state = owns ? speechUi : { mode: 'idle' as const, phase: 'none' as const }
    return capsuleChrome(state, pass, pass === 'normal' ? '常速' : '慢速')
  }

  return (
    <section className="flex flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-duo-soft px-2.5 py-0.5 text-[11px] font-semibold text-duo-dark dark:bg-duo-soft dark:text-[#89e219]">
          {piece.kind === 'story' ? '小故事' : '小播客'}
        </span>
        <h2 className="text-lg font-semibold">听一听</h2>
      </div>
      <p className="mt-1 text-base font-medium" lang="de">
        {piece.titleDe}
        <span className="ml-2 text-sm font-normal text-zinc-500">· {piece.titleZh}</span>
      </p>
      <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">{piece.hookZh}</p>

      {piece.extraWords && piece.extraWords.length > 0 && (
        <div className="mt-3">
          <div className="text-[11px] font-medium text-zinc-400">本段新词</div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {piece.extraWords.map((w) => (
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

      <div
        ref={scriptRef}
        className="listen-chat mt-4 max-h-[48vh] flex-1 space-y-3 overflow-y-auto pr-1"
      >
        {visible.map((line, i) => {
          const layout = layoutForPiece(piece.kind, line.speaker, speakers)
          const isCurrent = i === visible.length - 1
          const speaker = line.speaker || '旁白'
          const resolve = characterForSpeaker(speaker)
          const display = displayNameForResolve(resolve)
          const normal = lineChrome(line.id, 'normal')
          const slow = lineChrome(line.id, 'slow')
          const showBio =
            resolve.kind === 'roster' &&
            resolve.character.shortZh &&
            !seenBios.current.has(resolve.character.id) &&
            (seenBios.current.add(resolve.character.id), true)
          return (
            <div
              key={line.id}
              ref={isCurrent ? latestRef : undefined}
              className={`listen-line-enter ${isCurrent ? 'listen-line-current' : 'listen-line-muted'} ${layoutClass(layout)}`}
            >
              {layout === 'narrator' ? (
                <p className="text-center text-[11px] font-medium text-zinc-400">{display}</p>
              ) : (
                <div className="listen-speaker-row">
                  <CharacterAvatar resolve={resolve} size={32} />
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-duo">{display}</div>
                    {showBio ? (
                      <p className="text-[10px] leading-snug text-zinc-400">{resolve.kind === 'roster' ? resolve.character.shortZh : null}</p>
                    ) : null}
                  </div>
                </div>
              )}
              <p
                lang="de"
                className={`mt-1 text-base font-medium leading-relaxed ${
                  activeLineId === line.id ? 'example-playing' : ''
                }`}
              >
                {line.de}
              </p>
              {line.zh ? <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{line.zh}</p> : null}
              {isCurrent && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className={`listen-icon-btn ${normal.glow ? 'transport-playing' : ''}`}
                    aria-label="常速"
                    title="常速"
                    onPointerDown={() => unlockMobileSpeech()}
                    onClick={() => void playLine(line, 'normal')}
                  >
                    <Volume2 size={15} />
                    {normal.badge && <span className="teach-audio-badge" aria-hidden />}
                  </button>
                  <button
                    type="button"
                    className={`listen-icon-btn ${slow.glow ? 'transport-playing' : ''}`}
                    aria-label="慢速"
                    title="慢速"
                    onPointerDown={() => unlockMobileSpeech()}
                    onClick={() => void playLine(line, 'slow')}
                  >
                    <Turtle size={15} />
                    {slow.badge && <span className="teach-audio-badge" aria-hidden />}
                  </button>
                  <button
                    type="button"
                    className="listen-icon-btn"
                    aria-label="停止"
                    title="停止"
                    onClick={clearPlay}
                  >
                    <Square size={14} />
                  </button>
                </div>
              )}
            </div>
          )
        })}
      </div>

      <div className="mt-6 flex flex-col gap-2">
        {cta === '开始听' && (
          <button
            type="button"
            className="btn btn-gold w-full"
            onPointerDown={() => unlockMobileSpeech()}
            onClick={() => void revealAndPlay(0)}
          >
            开始听
          </button>
        )}
        {cta === '继续' && (
          <button
            type="button"
            className="btn btn-gold w-full"
            onPointerDown={() => unlockMobileSpeech()}
            onClick={() => void revealAndPlay(lineIdx + 1)}
          >
            继续
          </button>
        )}
        {cta === '完成，继续' && (
          <>
            {quizReady ? (
              <button
                type="button"
                className="btn btn-gold w-full"
                onClick={() => {
                  clearPlay()
                  onHeard()
                }}
              >
                完成，继续
              </button>
            ) : playFailed ? (
              <button
                type="button"
                className="btn btn-gold w-full"
                onClick={() => {
                  clearPlay()
                  onHeard()
                }}
              >
                完成，继续
              </button>
            ) : (
              <button type="button" className="btn btn-ghost w-full cursor-not-allowed opacity-60" disabled>
                完成，继续
              </button>
            )}
          </>
        )}
      </div>
    </section>
  )
}

function layoutClass(layout: ReturnType<typeof layoutForPiece>): string {
  switch (layout) {
    case 'bubble-left':
      return 'listen-bubble listen-bubble-left'
    case 'bubble-right':
      return 'listen-bubble listen-bubble-right'
    case 'narrator':
      return 'listen-caption listen-narrator-pop'
    default:
      return ''
  }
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
}) {
  const [index, setIndex] = useState(Math.min(startIndex, Math.max(0, questions.length - 1)))
  const [picked, setPicked] = useState<string | null>(null)
  const [status, setStatus] = useState<'idle' | 'correct' | 'wrong'>('idle')
  const advanceTimer = useRef<number | null>(null)
  const [showText, setShowText] = useState(showTranscriptDefault)
  const [heardOnce, setHeardOnce] = useState(!requirePlayAllFirst)
  const [playAttempted, setPlayAttempted] = useState(!requirePlayAllFirst)
  const [playFailed, setPlayFailed] = useState(false)
  const [activeLineId, setActiveLineId] = useState<string | null>(null)
  const [replaying, setReplaying] = useState(false)
  const playToken = useRef(0)
  const current = questions[index]
  // 选项顺序每题随机打乱：数据里正确答案固定在第一项，不打乱即可被猜中。
  const shuffledOptions = useMemo(() => {
    const opts = [...(current?.options ?? [])]
    for (let i = opts.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[opts[i], opts[j]] = [opts[j], opts[i]]
    }
    return opts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id])

  const clearPlay = useCallback(() => {
    playToken.current += 1
    setActiveLineId(null)
    setReplaying(false)
    stop()
  }, [stop])

  useEffect(() => () => clearPlay(), [clearPlay])

  useEffect(() => {
    setPicked(null)
    setStatus('idle')
    clearPlay()
    return () => {
      if (advanceTimer.current) window.clearTimeout(advanceTimer.current)
    }
  }, [index, clearPlay])

  const replaySentenceBySentence = async () => {
    unlockMobileSpeech()
    const token = ++playToken.current
    setReplaying(true)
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
        setReplaying(false)
        if (failed) setPlayFailed(true)
        else {
          setHeardOnce(true)
          setPlayFailed(false)
        }
      }
    }
  }

  const canAnswer = !requirePlayAllFirst || heardOnce || (playFailed && playAttempted)
  void doneLabel // feedback CTA is always 继续; piece advance uses onAllDone

  const pick = (optId: string) => {
    if (!canAnswer || status !== 'idle' || !current) return
    setPicked(optId)
    const ok = optId === current.answerId
    if (ok) {
      setStatus('correct')
      if (advanceTimer.current) window.clearTimeout(advanceTimer.current)
      advanceTimer.current = window.setTimeout(() => advanceIdle(), courseCorrectDelayMs())
    } else {
      setStatus('wrong')
      courseWrongHaptic()
      onWrong(current.id)
    }
  }

  /** Idle + next index (or done) in one update — no CTA flash. */
  const advanceIdle = () => {
    if (advanceTimer.current) {
      window.clearTimeout(advanceTimer.current)
      advanceTimer.current = null
    }
    clearPlay()
    setPicked(null)
    setStatus('idle')
    if (index + 1 >= questions.length) {
      onAllDone()
      return
    }
    const ni = index + 1
    setIndex(ni)
    onQuestionChange?.(ni)
  }

  const replayChrome = capsuleChrome(
    replaying ? speechUi : { mode: 'idle', phase: 'none' },
    'normal',
    '再听一遍',
  )

  if (!current) return null

  return (
    <section className="flex flex-1 flex-col">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{subtitle}</p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={`btn btn-gold h-10 ${replayChrome.glow ? 'transport-playing' : ''}`}
          aria-label={replayChrome.ariaLabel}
          onPointerDown={() => unlockMobileSpeech()}
          onClick={() => void replaySentenceBySentence()}
        >
          <Volume2 size={15} /> 再听一遍
          {replayChrome.badge && <span className="teach-audio-badge" aria-hidden />}
        </button>
        <button
          type="button"
          className="listen-icon-btn"
          aria-label="停止"
          title="停止"
          onClick={clearPlay}
        >
          <Square size={14} />
        </button>
        <button type="button" className="btn btn-ghost h-10" onClick={() => setShowText((v) => !v)}>
          {showText ? '隐藏文本' : '显示文本'}
        </button>
      </div>

      {showText && (
        <ul className="mt-4 max-h-48 space-y-2 overflow-y-auto">
          {lines.map((line) => (
            <li
              key={line.id}
              className={`rounded-xl border border-zinc-200 px-3 py-2 text-sm dark:border-zinc-700 ${
                activeLineId === line.id ? 'ring-1 ring-[#58cc02]/60' : ''
              }`}
            >
              <div className="text-[11px] text-duo">{line.speaker || '旁白'}</div>
              <p lang="de" className={activeLineId === line.id ? 'example-playing font-medium' : 'font-medium'}>
                {line.de}
              </p>
              {line.zh ? <p className="text-zinc-500">{line.zh}</p> : null}
            </li>
          ))}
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
          <div className={`mt-4 flex flex-col gap-2 ${status === 'wrong' ? 'course-answer-shake' : ''}`}>
            {shuffledOptions.map((opt) => {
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

          {status === 'wrong' && (
            <>
              <div className="course-feedback-slot">
                <p className="font-medium text-red-500 dark:text-red-300">
                  {mcWrongHint(
                    current.options.find((o) => o.id === current.answerId)?.text ?? '',
                    current.options.find((o) => o.id === picked)?.text,
                  )}
                </p>
                <p className="mt-1 text-sm text-zinc-500">{listenQuizWrongExtra()}</p>
                <p className="mt-1 text-xs text-zinc-500">{WRONG_ERROR_BOOK_SHORT}</p>
              </div>
              {courseVerdictCta(status) === '继续' ? (
                <button type="button" className="btn btn-gold mt-3" onClick={advanceIdle}>
                  继续
                </button>
              ) : null}
            </>
          )}
        </div>
      )}
    </section>
  )
}

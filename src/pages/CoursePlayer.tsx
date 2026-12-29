import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import QuestBridgeBanner from '../components/QuestBridgeBanner'
import PasswortNoteReader from '../components/PasswortNoteReader'
import { shouldOfferVerbQuest } from '../data/courses/a1-path/buildPasswortUnit'
import { BookOpen, Check, ListOrdered, Star, Turtle, Volume2, X } from 'lucide-react'
import { ALL_UNITS, unitById, courseOfUnit } from '../data/courses/catalog'
import type { CourseItem, CourseStep, CourseUnit } from '../data/courses/types'
import { IpaLine } from '../components/IpaLine'
import { ShadowRead } from '../components/ShadowRead'
import MatchGame from '../components/MatchGame'
import SpellDictation from '../components/SpellDictation'
import NumberTrainer from '../components/NumberTrainer'
import { useSpeech } from '../hooks/useSpeech'
import { useStore } from '../store'
import { transcribed } from '../lib/exercises'
import {
  addError,
  clearWordsInProgress,
  completeUnit,
  isUnitCompleted,
  isUnitUnlocked,
  loadCourseProgress,
  nextUnitId,
  saveCourseProgress,
  saveWordsInProgress,
  wordsInProgressFor,
  recordUnitStars,
  type CourseWordsInProgress,
} from '../lib/course-progress'
import { appendAnswerEvent } from '../lib/bank-answer-events'
import {
  buildUnitPractice,
  type CoursePracticeItem,
} from '../lib/course-practice'
import {
  buildCourseSentenceDrills,
  buildCourseTranslateDrills,
  matchPairsFromCourse,
  spellPoolFromCourse,
  type CourseSentenceDrill,
  type CourseTranslateDrill,
} from '../lib/course-pools'
import { gradeCloze, gradeTileOrder } from '../lib/practice-games'
import { capsuleChrome } from '../lib/teach-playback-ui'
import { primeMobileTtsAudio, unlockMobileSpeech } from '../lib/tts'
import { isShadowDialogOpen } from '../lib/shadow-session'
import CourseListen from '../components/CourseListen'
import TeachCardSwiper from '../components/TeachCardSwiper'
import { decideTeachAutoplay } from '../lib/teach-autoplay'
import { courseTeachAutoplayText } from '../lib/course-listen-ui'
import { primeLetterAudio } from '../lib/letter-audio'
import { courseRunStars } from '../lib/course-stars'
import { courseCorrectDelayMs, courseVerdictCta } from '../lib/course-verdict'
import {
  classifyDrillKey,
  isTextInputTarget,
  judgeTypedEnter,
  shouldAutofocusDrillInput,
  typedAnswerMatches,
} from '../lib/drill-shortcuts'
import { courseTeachSwipeHint } from '../lib/teach-swipe-hint'
import {
  WRONG_ERROR_BOOK,
  articleWrongHint,
  courseWrongHaptic,
  mcWrongHint,
  tilesWrongHint,
  writeWrongHint,
} from '../lib/course-feedback'
import { unitGoalFor, unitGrammarFocusFor } from '../data/courses/catalog'
import {
  charactersFromSpeakers,
  coverCastLine,
} from '../data/characters'

/** color-only 高亮目标词；找不到则原样返回。 */
function highlightGerman(sentence: string, target: string) {
  const needle = target.trim()
  if (!needle) return sentence
  let i = sentence.indexOf(needle)
  if (i < 0) {
    const lower = sentence.toLocaleLowerCase('de')
    const n = needle.toLocaleLowerCase('de')
    i = lower.indexOf(n)
  }
  if (i < 0) return sentence
  return (
    <>
      {sentence.slice(0, i)}
      <span className="font-semibold text-duo">
        {sentence.slice(i, i + needle.length)}
      </span>
      {sentence.slice(i + needle.length)}
    </>
  )
}


/**
 * COM-30: shared live-match + desktop keyboard wiring for course typed write/cloze.
 * Declared before any early return so hook order stays stable.
 */
function useCourseTypedKeys(opts: {
  resetKey: string
  enabled: boolean
  answer: string
  typed: string
  status: 'idle' | 'correct' | 'wrong'
  onCorrectNow: () => void
  onWrong: () => void
  onContinue: () => void
  onReplay: () => void
}) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const lockRef = useRef(false)
  const latest = useRef(opts)
  latest.current = opts

  useEffect(() => {
    lockRef.current = false
    if (latest.current.enabled && shouldAutofocusDrillInput()) inputRef.current?.focus()
  }, [opts.resetKey])

  const correctNow = () => {
    if (lockRef.current) return
    lockRef.current = true
    latest.current.onCorrectNow()
  }

  const onChange = (value: string, setTyped: (v: string) => void) => {
    setTyped(value)
    const o = latest.current
    if (!o.enabled || o.status !== 'idle' || lockRef.current) return
    if (typedAnswerMatches(value, o.answer)) correctNow()
  }

  const handle = (e: KeyboardEvent, inTextInput: boolean) => {
    const o = latest.current
    const action = classifyDrillKey(e, { inTextInput, allowUnknown: false, allowMcDigits: false })
    if (action === 'replay') {
      e.preventDefault()
      o.onReplay()
      return
    }
    if (action !== 'enter') return
    if (o.status === 'wrong') {
      e.preventDefault()
      o.onContinue()
      return
    }
    if (!o.enabled || o.status !== 'idle' || !inTextInput) return
    const verdict = judgeTypedEnter({
      typed: o.typed,
      answer: o.answer,
      wrongShowing: false,
      isComposing: e.isComposing,
    })
    if (verdict === 'advance') {
      e.preventDefault()
      correctNow()
    } else if (verdict === 'wrong') {
      e.preventDefault()
      o.onWrong()
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTextInputTarget(e.target)) return
      handle(e, false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return {
    inputRef,
    onChange,
    onKeyDown: (e: { nativeEvent: KeyboardEvent }) => handle(e.nativeEvent, true),
  }
}

export default function CoursePlayer() {
  const { unitId } = useParams<{ unitId: string }>()
  const unit = unitById(unitId)
  const progress = loadCourseProgress()
  if (!unit) return <Navigate to="/study" replace />
  if (!isUnitUnlocked(progress, unit.id)) return <Navigate to="/study" replace />
  if (unit.kind === 'words') return <WordsCourseFlow unit={unit} />
  return <ActivityCourseFlow unit={unit} />
}

function finishAndSave(unitId: string) {
  const next = completeUnit(loadCourseProgress(), unitId)
  saveCourseProgress(next)
  return next
}

function ActivityCourseFlow({ unit }: { unit: CourseUnit }) {
  const nav = useNavigate()
  const course = courseOfUnit(unit.id)
  const courseUnitCount = course?.units.length ?? 0
  const courseTitle = course?.title ?? '走遍德国'
  const [phase, setPhase] = useState<'cover' | 'activity' | 'recap'>('cover')
  const [runStars, setRunStars] = useState(5)
  const progress = loadCourseProgress()

  const markDone = (stars = 5) => {
    setRunStars(stars)
    let next = completeUnit(loadCourseProgress(), unit.id)
    next = recordUnitStars(next, unit.id, stars)
    saveCourseProgress(next)
    setPhase('recap')
  }

  if (phase === 'activity') {
    if (unit.kind === 'scene' && unit.sceneId) {
      return <Navigate to={`/scene/${unit.sceneId}?courseUnit=${encodeURIComponent(unit.id)}`} replace />
    }
    if (unit.kind === 'skill-spell') {
      const pool = spellPoolFromCourse(progress.completedUnitIds)
      return (
        <SpellDictation
          externalPool={pool}
          maxItems={8}
          onCourseComplete={markDone}
          onExit={() => nav('/study')}
        />
      )
    }
    if (unit.kind === 'skill-numbers') {
      return (
        <NumberTrainer
          maxTasks={8}
          courseListenFirst={unit.id === 'a1-skill-numbers'}
          onCourseComplete={markDone}
          onExit={() => nav('/study')}
        />
      )
    }
    if (unit.kind === 'practice-match') {
      return (
        <MatchGame
          fixedEntries={matchPairsFromCourse(progress.completedUnitIds)}
          onCourseComplete={markDone}
          onExit={() => nav('/study')}
        />
      )
    }
    if (unit.kind === 'practice-translate') {
      return (
        <CourseTranslateActivity
          unit={unit}
          completedUnitIds={progress.completedUnitIds}
          onDone={markDone}
          onExit={() => nav('/study')}
        />
      )
    }
    if (unit.kind === 'practice-sentences') {
      return (
        <CourseSentenceActivity
          unit={unit}
          completedUnitIds={progress.completedUnitIds}
          onDone={markDone}
          onExit={() => nav('/study')}
        />
      )
    }
  }

  const next = nextUnitId(unit.id)
  const after = loadCourseProgress()
  const nextUnlocked = next ? isUnitUnlocked(after, next) : false

  return (
    <div className="duo-lesson-shell p-safe bg-[var(--duo-bg)]">
      <header className="duo-lesson-top flex items-center justify-between gap-3 px-4">
        <button type="button" onClick={() => nav('/study')} className="rounded-lg p-1.5 text-zinc-400" aria-label="返回">
          <X size={18} />
        </button>
        <div className="min-w-0 text-center">
          <div className="truncate text-sm font-semibold">{unit.title}</div>
          <div className="text-[11px] text-zinc-400">课程 · {courseTitle}</div>
        </div>
        <span className="w-8" />
      </header>
      <main className="duo-lesson-main flex flex-1 flex-col px-4">
        {phase === 'cover' && (
          <section className="card flex flex-1 flex-col justify-center p-6 text-center">
            <BookOpen size={28} className="mx-auto text-duo" />
            <h1 className="mt-4 text-2xl font-bold tracking-tight">{unit.title}</h1>
            <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">{unit.hook}</p>
            {unitGoalFor(unit) !== unit.hook ? (
              <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">{unitGoalFor(unit)}</p>
            ) : null}
            {unitGrammarFocusFor(unit) !== unit.tip ? (
              <p className="mt-2 text-xs leading-relaxed text-duo-dark/80">{unitGrammarFocusFor(unit)}</p>
            ) : null}
            <p className="mt-2 text-xs text-zinc-400">第 {unit.order} / {courseUnitCount} 课</p>
            <button
              type="button"
              className="btn btn-gold mt-8 self-center px-8"
              onClick={() => {
                unlockMobileSpeech()
                // COM-36: 在进入手势里同步解锁字母录音 <audio>，让首题自动逐字母朗读可在 iOS 出声。
                primeLetterAudio()
                setPhase('activity')
              }}
            >
              {progress.completedUnitIds.includes(unit.id) ? '再学一次' : '开始'}
            </button>
          </section>
        )}
        {phase === 'recap' && (
          <section className="card flex flex-1 flex-col p-6">
            <h2 className="text-xl font-bold">本课完成</h2>
            <div className="course-stars mt-3" aria-label={`本课 ${runStars} / 5 星`}>
              <div className="flex items-center gap-1">
                {Array.from({ length: 5 }, (_, i) => (
                  <Star
                    key={i}
                    size={22}
                    className={i < runStars ? 'fill-amber-400 text-amber-400' : 'text-zinc-300 dark:text-zinc-600'}
                    aria-hidden
                  />
                ))}
              </div>
              <p className="mt-1 text-sm font-medium text-duo-dark">本课 {runStars} / 5 星</p>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">{unit.recap}
            {shouldOfferVerbQuest(unit) ? (
              <div className="mt-4 w-full max-w-md"><QuestBridgeBanner compact={false} /></div>
            ) : null}</p>
            <p className="mt-3 text-xs leading-relaxed text-zinc-400">{unit.tip}</p>
            <div className="duo-lesson-footer mt-auto flex flex-col gap-2">
              {next && nextUnlocked && (
                <Link to={`/course/${next}`} className="btn btn-gold w-full">
                  下一课
                </Link>
              )}
              <Link to="/study" className="btn btn-ghost w-full">
                返回学习模式
              </Link>
            </div>
          </section>
        )}
      </main>
    </div>
  )
}

function CourseTranslateActivity({
  unit,
  completedUnitIds,
  onDone,
  onExit,
}: {
  unit: CourseUnit
  completedUnitIds: string[]
  onDone: (stars?: number) => void
  onExit: () => void
}) {
  const drills = useMemo(() => buildCourseTranslateDrills(completedUnitIds, 8), [completedUnitIds])
  const [index, setIndex] = useState(0)
  const [typed, setTyped] = useState('')
  const [picked, setPicked] = useState<string | null>(null)
  const [status, setStatus] = useState<'idle' | 'correct' | 'wrong'>('idle')
  const [missCount, setMissCount] = useState(0)
  const advanceTimer = useRef<number | null>(null)
  const recordStudy = useStore((s) => s.recordStudy)
  const { speak, stop } = useSpeech()
  const typedDrill = drills[index] as CourseTranslateDrill | undefined
  const typedActions = useRef({
    correct: () => {},
    wrong: () => {},
    cont: () => {},
    replay: () => {},
  })
  const typedKeys = useCourseTypedKeys({
    resetKey: `translate:${index}`,
    enabled: typedDrill?.kind === 'write',
    answer: typedDrill && typedDrill.kind === 'write' ? typedDrill.answer : '',
    typed,
    status,
    onCorrectNow: () => typedActions.current.correct(),
    onWrong: () => typedActions.current.wrong(),
    onContinue: () => typedActions.current.cont(),
    onReplay: () => typedActions.current.replay(),
  })

  useEffect(() => {
    setTyped('')
    setPicked(null)
    setStatus('idle')
    stop()
    return () => {
      if (advanceTimer.current) window.clearTimeout(advanceTimer.current)
    }
  }, [index, stop])

  if (drills.length === 0) {
    return (
      <div className="duo-lesson-shell p-safe items-center justify-center gap-4 bg-[var(--duo-bg)] px-4 text-center">
        <p className="text-sm text-zinc-500">学过的词还不够做翻译，先完成前面的词课吧。</p>
        <button type="button" className="btn btn-gold" onClick={() => onDone()}>
          完成本课
        </button>
        <button type="button" className="btn btn-ghost" onClick={onExit}>
          返回
        </button>
      </div>
    )
  }

  const current = drills[index] as CourseTranslateDrill
  const finish = () => {
    const stars = courseRunStars({ scored: drills.length, missed: missCount })
    onDone(stars)
  }
  const advanceIdle = () => {
    if (advanceTimer.current) {
      window.clearTimeout(advanceTimer.current)
      advanceTimer.current = null
    }
    setTyped('')
    setPicked(null)
    setStatus('idle')
    if (index + 1 >= drills.length) finish()
    else setIndex((i) => i + 1)
  }
  const markWrong = () => {
    setStatus('wrong')
    courseWrongHaptic()
    setMissCount((n) => n + 1)
    const next = addError(loadCourseProgress(), current.itemId)
    saveCourseProgress(next)
  }
  const markCorrect = () => {
    setStatus('correct')
    recordStudy(1)
    if (advanceTimer.current) window.clearTimeout(advanceTimer.current)
    advanceTimer.current = window.setTimeout(() => advanceIdle(), courseCorrectDelayMs())
  }
  /** COM-30: typed write/cloze correct → next immediately (no success delay). Same scoring as markCorrect. */
  const markCorrectNow = () => {
    recordStudy(1)
    if (advanceTimer.current) {
      window.clearTimeout(advanceTimer.current)
      advanceTimer.current = null
    }
    advanceIdle()
  }

  typedActions.current = {
    correct: markCorrectNow,
    wrong: markWrong,
    cont: () => advanceIdle(),
    replay: () => {
      if (current.kind === 'write') void speak(current.sentence.de)
    },
  }

  return (
    <div className="duo-lesson-shell p-safe bg-[var(--duo-bg)]">
      <header className="duo-lesson-top flex items-center justify-between px-4">
        <button type="button" onClick={onExit} className="rounded-lg p-1.5 text-zinc-400" aria-label="返回">
          <X size={18} />
        </button>
        <div className="text-sm font-semibold">{unit.title} · {index + 1}/{drills.length}</div>
        <span className="w-8" />
      </header>
      <main className="duo-lesson-main flex flex-1 flex-col px-4">
        <div className="card flex flex-1 flex-col p-5">
          {current.kind === 'write' && (
            <>
              <p className="text-sm text-zinc-500">中译德</p>
              <p className="mt-1 text-lg font-medium">{current.promptZh}</p>
              <input
                className={`mt-4 w-full rounded-xl border border-zinc-200 bg-white px-3 py-3 text-lg dark:border-white/10 dark:bg-zinc-900 ${
                  status === 'correct' ? 'course-answer-correct' : status === 'wrong' ? 'course-answer-wrong course-answer-shake' : ''
                }`}
                lang="de"
                autoCapitalize="off"
                ref={typedKeys.inputRef}
                value={typed}
                disabled={status !== 'idle'}
                autoComplete="off"
                enterKeyHint="done"
                onChange={(e) => typedKeys.onChange(e.target.value, setTyped)}
                onKeyDown={(e) => typedKeys.onKeyDown(e)}
              />
              <p className="shortcut-hint mt-3 text-center text-[11px] text-zinc-400 dark:text-zinc-500" aria-hidden>
                输入正确即下一词 · Enter 判断 · Alt+R 重播
              </p>
            </>
          )}
          {current.kind === 'read' && (
            <>
              <p className="text-sm text-zinc-500">德译中</p>
              <div className="mt-1 flex items-center gap-2">
                <p className="text-lg font-medium" lang="de">{current.promptText}</p>
                <button type="button" className="btn btn-ghost h-8" onClick={() => void speak(current.promptText)} aria-label="朗读">
                  <Volume2 size={14} />
                </button>
              </div>
              <div className="mt-4 flex flex-col gap-2">
                {current.options.map((opt) => {
                  const isPicked = picked === opt
                  const cls =
                    status === 'idle'
                      ? 'card'
                      : opt === current.answerZh
                        ? 'card course-answer-correct'
                        : isPicked
                          ? 'card course-answer-wrong'
                          : 'card opacity-60'
                  return (
                    <button
                      key={opt}
                      type="button"
                      className={`${cls} px-3 py-3 text-left text-base`}
                      disabled={status !== 'idle'}
                      onClick={() => {
                        setPicked(opt)
                        if (opt === current.answerZh) markCorrect()
                        else markWrong()
                      }}
                    >
                      {opt}
                    </button>
                  )
                })}
              </div>
            </>
          )}
          {status === 'wrong' && (
            <>
              <div className="course-feedback-slot">
                <p className="font-medium text-red-500 dark:text-red-300">
                  {current.kind === 'write'
                    ? writeWrongHint(current.answer, typed)
                    : mcWrongHint(current.answerZh, picked)}
                </p>
                <p className="mt-1 text-sm text-zinc-500">{WRONG_ERROR_BOOK}</p>
              </div>
              {courseVerdictCta(status) === '继续' ? (
                <button type="button" className="btn btn-gold mt-3 w-full" onClick={advanceIdle}>
                  继续
                </button>
              ) : null}
            </>
          )}
        </div>
      </main>
    </div>
  )
}

function CourseSentenceActivity({
  unit,
  completedUnitIds,
  onDone,
  onExit,
}: {
  unit: CourseUnit
  completedUnitIds: string[]
  onDone: (stars?: number) => void
  onExit: () => void
}) {
  const drills = useMemo(() => buildCourseSentenceDrills(completedUnitIds, 8), [completedUnitIds])
  const [index, setIndex] = useState(0)
  const [typed, setTyped] = useState('')
  const [placed, setPlaced] = useState<number[]>([])
  const [status, setStatus] = useState<'idle' | 'correct' | 'wrong'>('idle')
  const [missCount, setMissCount] = useState(0)
  const advanceTimer = useRef<number | null>(null)
  const recordStudy = useStore((s) => s.recordStudy)
  const { speak, stop } = useSpeech()
  const clozeDrill = drills[index] as CourseSentenceDrill | undefined
  const typedActions = useRef({
    correct: () => {},
    wrong: () => {},
    cont: () => {},
    replay: () => {},
  })
  const typedKeys = useCourseTypedKeys({
    resetKey: `sentence:${index}`,
    enabled: clozeDrill?.kind === 'cloze',
    answer: clozeDrill && clozeDrill.kind === 'cloze' ? clozeDrill.answer : '',
    typed,
    status,
    onCorrectNow: () => typedActions.current.correct(),
    onWrong: () => typedActions.current.wrong(),
    onContinue: () => typedActions.current.cont(),
    onReplay: () => typedActions.current.replay(),
  })

  useEffect(() => {
    setTyped('')
    setPlaced([])
    setStatus('idle')
    stop()
    return () => {
      if (advanceTimer.current) window.clearTimeout(advanceTimer.current)
    }
  }, [index, stop])

  if (drills.length === 0) {
    return (
      <div className="duo-lesson-shell p-safe items-center justify-center gap-4 bg-[var(--duo-bg)] px-4 text-center">
        <p className="text-sm text-zinc-500">学过的句子还不够做补缺/组句，先完成前面的词课吧。</p>
        <button type="button" className="btn btn-gold" onClick={() => onDone()}>
          完成本课
        </button>
        <button type="button" className="btn btn-ghost" onClick={onExit}>
          返回
        </button>
      </div>
    )
  }

  const current = drills[index] as CourseSentenceDrill
  const finish = () => {
    const stars = courseRunStars({ scored: drills.length, missed: missCount })
    onDone(stars)
  }
  const advanceIdle = () => {
    if (advanceTimer.current) {
      window.clearTimeout(advanceTimer.current)
      advanceTimer.current = null
    }
    setTyped('')
    setPlaced([])
    setStatus('idle')
    if (index + 1 >= drills.length) finish()
    else setIndex((i) => i + 1)
  }
  const markWrong = () => {
    setStatus('wrong')
    courseWrongHaptic()
    setMissCount((n) => n + 1)
    const next = addError(loadCourseProgress(), current.itemId)
    saveCourseProgress(next)
  }
  const markCorrect = () => {
    setStatus('correct')
    recordStudy(1)
    if (advanceTimer.current) window.clearTimeout(advanceTimer.current)
    advanceTimer.current = window.setTimeout(() => advanceIdle(), courseCorrectDelayMs())
  }
  /** COM-30: typed write/cloze correct → next immediately (no success delay). Same scoring as markCorrect. */
  const markCorrectNow = () => {
    recordStudy(1)
    if (advanceTimer.current) {
      window.clearTimeout(advanceTimer.current)
      advanceTimer.current = null
    }
    advanceIdle()
  }

  typedActions.current = {
    correct: markCorrectNow,
    wrong: markWrong,
    cont: () => advanceIdle(),
    replay: () => {
      if (current.sentence?.de) void speak(current.sentence.de)
    },
  }

  return (
    <div className="duo-lesson-shell p-safe bg-[var(--duo-bg)]">
      <header className="duo-lesson-top flex items-center justify-between px-4">
        <button type="button" onClick={onExit} className="rounded-lg p-1.5 text-zinc-400" aria-label="返回">
          <X size={18} />
        </button>
        <div className="text-sm font-semibold">{unit.title} · {index + 1}/{drills.length}</div>
        <span className="w-8" />
      </header>
      <main className="duo-lesson-main flex flex-1 flex-col px-4">
        <div className="card flex flex-1 flex-col p-5">
          {current.kind === 'cloze' && (
            <>
              <p className="text-lg" lang="de">{current.display}</p>
              <p className="mt-2 text-sm text-zinc-500">提示：{current.hint}</p>
              <input
                className={`mt-4 w-full rounded-xl border border-zinc-200 bg-white px-3 py-3 text-lg dark:border-white/10 dark:bg-zinc-900 ${
                  status === 'correct' ? 'course-answer-correct' : status === 'wrong' ? 'course-answer-wrong course-answer-shake' : ''
                }`}
                lang="de"
                autoCapitalize="off"
                ref={typedKeys.inputRef}
                value={typed}
                disabled={status !== 'idle'}
                autoComplete="off"
                enterKeyHint="done"
                onChange={(e) => typedKeys.onChange(e.target.value, setTyped)}
                onKeyDown={(e) => typedKeys.onKeyDown(e)}
              />
              <p className="shortcut-hint mt-3 text-center text-[11px] text-zinc-400 dark:text-zinc-500" aria-hidden>
                输入正确即下一词 · Enter 判断 · Alt+R 重播
              </p>
            </>
          )}
          {current.kind === 'tiles' && (
            <>
              <button type="button" className="btn btn-ghost mb-3 h-9 self-start" onClick={() => void speak(current.sentence.de)}>
                <Volume2 size={14} /> 听原句
              </button>
              <div
                className={`min-h-12 rounded-xl border border-dashed border-zinc-200 p-3 dark:border-white/10 ${
                  status === 'correct' ? 'course-answer-correct' : status === 'wrong' ? 'course-answer-wrong course-answer-shake' : ''
                }`}
              >
                <div className="flex flex-wrap gap-2">
                  {placed.map((ti, pi) => (
                    <button key={pi} type="button" className="card px-3 py-2 text-sm" disabled={status !== 'idle'} onClick={() => setPlaced((prev) => prev.filter((_, j) => j !== pi))}>
                      {current.tiles[ti]}
                    </button>
                  ))}
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {current.tiles.map((tile, ti) => (
                  <button
                    key={ti}
                    type="button"
                    disabled={placed.includes(ti) || status !== 'idle'}
                    className="card px-3 py-2 text-sm disabled:opacity-30"
                    onClick={() => {
                      const next = [...placed, ti]
                      setPlaced(next)
                      if (next.length === current.answer.length) {
                        const picked = next.map((i) => current.tiles[i])
                        if (gradeTileOrder(picked, current.answer)) markCorrect()
                        else markWrong()
                      }
                    }}
                  >
                    {tile}
                  </button>
                ))}
              </div>
            </>
          )}
          {status === 'wrong' && (
            <>
              <div className="course-feedback-slot">
                <p className="font-medium text-red-500 dark:text-red-300">
                  {current.kind === 'cloze'
                    ? writeWrongHint(current.answer, typed)
                    : tilesWrongHint(current.answer.join(' '))}
                </p>
                <p className="mt-1 text-sm text-zinc-500">{WRONG_ERROR_BOOK}</p>
              </div>
              {courseVerdictCta(status) === '继续' ? (
                <button type="button" className="btn btn-gold mt-3 w-full" onClick={advanceIdle}>
                  继续
                </button>
              ) : null}
            </>
          )}
        </div>
      </main>
    </div>
  )
}

function WordsCourseFlow({ unit }: { unit: CourseUnit }) {
  const nav = useNavigate()
  const course = courseOfUnit(unit.id)
  const courseUnitCount = course?.units.length ?? 0
  const courseTitle = course?.title ?? '走遍德国'
  const [liveItems, setLiveItems] = useState<CourseItem[]>(() => unit.items ?? [])
  const [practiceLoading, setPracticeLoading] = useState(Boolean(unit.practiceRemote && unit.noteLessonId))
  const [practiceLoadError, setPracticeLoadError] = useState<string | null>(null)
  const unitWithItems = useMemo(() => ({ ...unit, items: liveItems }), [unit, liveItems])
  const items = liveItems
  const initialProgress = loadCourseProgress()
  const completedAlready = isUnitCompleted(initialProgress, unit.id)
  const saved = !completedAlready ? wordsInProgressFor(initialProgress, unit.id) : null
  const restoredPractice = Array.isArray(saved?.practiceItems)
    ? (saved!.practiceItems as CoursePracticeItem[])
    : null

  const [step, setStep] = useState<CourseStep>(() => {
    if (saved?.step === 'teach' || saved?.step === 'practice' || saved?.step === 'listen') return saved.step
    return 'cover'
  })
  const [teachIdx, setTeachIdx] = useState(() => saved?.teachIdx ?? 0)
  const [practiceIdx, setPracticeIdx] = useState(() => saved?.practiceIdx ?? 0)
  const [missed, setMissed] = useState<string[]>([])
  const [listenMissIds, setListenMissIds] = useState<string[]>([])
  const [runStars, setRunStars] = useState(5)
  const [practice, setPractice] = useState<CoursePracticeItem[]>(
    () => restoredPractice && restoredPractice.length > 0 ? restoredPractice : buildUnitPractice(unitWithItems),
  )

  useEffect(() => {
    let cancelled = false
    if (!(unit.practiceRemote && unit.noteLessonId)) {
      setLiveItems(unit.items ?? [])
      setPracticeLoading(false)
      setPracticeLoadError(null)
      return () => {
        cancelled = true
      }
    }
    setPracticeLoading(true)
    setPracticeLoadError(null)
    fetch(`/passwort-notes/practice/${encodeURIComponent(unit.noteLessonId)}.json`, { cache: 'no-cache' })
      .then(async (res) => {
        if (!res.ok) throw new Error(`练习词条加载失败（${res.status}）`)
        const data = (await res.json()) as { items?: CourseItem[] }
        return Array.isArray(data.items) ? data.items : []
      })
      .then((remoteItems) => {
        if (cancelled) return
        // 笔记抽出的词条约 1/3 是占位释义或整段笔记，过滤后再教；写回目录单元，
        // 否则 course-progress 在静态目录里找不到词条，错题进不了错题本、复习盒子为空。
        const usable = remoteItems.filter((it) => {
          const zh = (it.zh ?? '').trim()
          const szh = (it.sentenceZh ?? '').trim()
          if (!zh || /笔记短语|笔记词汇/.test(zh) || /笔记短语|笔记词汇/.test(szh)) return false
          if (zh.length > 20 || szh.length > 20) return false
          return true
        })
        unit.items = usable
        const catalogUnit = ALL_UNITS.find((u) => u.id === unit.id)
        if (catalogUnit && catalogUnit !== unit) catalogUnit.items = usable
        setLiveItems(usable)
        setPracticeLoading(false)
        // 旧存档的 teachIdx/practiceItems 按过滤前的词条数生成，下标可能越界导致白屏：
        // 远程课一律按过滤后的词条重建练习，并把下标夹回范围内。
        setTeachIdx((prev) => (usable.length > 0 ? Math.min(prev, usable.length - 1) : 0))
        if (usable.length === 0) setStep('cover')
        const hydrated = { ...unit, items: usable }
        const freshPractice = buildUnitPractice(hydrated)
        setPractice(freshPractice)
        setPracticeIdx((prev) => Math.max(0, Math.min(prev, Math.max(0, freshPractice.length - 1))))
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setPracticeLoadError(err instanceof Error ? err.message : '练习词条加载失败')
        setPracticeLoading(false)
        // 加载失败时停在封面显示错误，不要停在无词条的教学/练习页白屏。
        setStep('cover')
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unit.id, unit.practiceRemote, unit.noteLessonId])
  // 存档下标越界时夹回最后一项（TeachPane 取不到词会渲染空，整页白屏）。
  useEffect(() => {
    if (liveItems.length > 0 && teachIdx > liveItems.length - 1) setTeachIdx(liveItems.length - 1)
  }, [liveItems, teachIdx])
  const { speak, speakLesson, stop, speechUi } = useSpeech()
  const slowRate = useStore((s) => s.settings.slowRate)
  const autoSpeak = useStore((s) => s.settings.autoSpeak)
  const recordStudy = useStore((s) => s.recordStudy)
  const playToken = useRef(0)
  const [activePass, setActivePass] = useState<'normal' | 'slow' | 'fast' | null>(null)
  const gestureSpeakDone = useRef(false)
  /** Index whose headword autoplay was started inside the cover/resume click. */
  const gestureKickIdx = useRef<number | null>(null)

  const [listenPieceIdx, setListenPieceIdx] = useState(() => saved?.listenPieceIdx ?? 0)
  const [listenPhase, setListenPhase] = useState<'audio' | 'quiz'>(
    () => saved?.listenPhase === 'quiz' ? 'quiz' : 'audio',
  )
  const [listenQuestionIdx, setListenQuestionIdx] = useState(() => saved?.listenQuestionIdx ?? 0)
  const [listenLineIdx, setListenLineIdx] = useState(() =>
    typeof saved?.listenLineIdx === 'number' ? saved.listenLineIdx : -1,
  )

  const persistMid = (next: Partial<CourseWordsInProgress> & { step: 'teach' | 'listen' | 'practice' }) => {
    if (completedAlready) return
    const snap: CourseWordsInProgress = {
      unitId: unit.id,
      step: next.step,
      teachIdx: next.teachIdx ?? teachIdx,
      practiceIdx: next.practiceIdx ?? practiceIdx,
      practiceItems: (next.practiceItems as unknown[]) ?? (practice as unknown[]),
      listenPieceIdx: next.listenPieceIdx ?? listenPieceIdx,
      listenPhase: next.listenPhase ?? listenPhase,
      listenQuestionIdx: next.listenQuestionIdx ?? listenQuestionIdx,
      listenLineIdx: next.listenLineIdx ?? listenLineIdx,
    }
    saveCourseProgress(saveWordsInProgress(loadCourseProgress(), snap))
  }

  const clearPlay = useCallback(() => {
    playToken.current += 1
    setActivePass(null)
    stop()
  }, [stop])

  useEffect(() => () => clearPlay(), [clearPlay])
  // Do not clearPlay on every step change: TeachPane autoplay runs in a child
  // effect and would be cancelled when arriving at teach. go()/exit still stop audio.
  useEffect(() => {
    clearPlay()
  }, [unit.id, clearPlay])

  const go = (next: CourseStep) => {
    if (isShadowDialogOpen()) return
    // Entering teach must not clearPlay: startLesson kicks headword in the same click.
    if (next !== 'teach' && next !== 'practice') clearPlay()
    setStep(next)
  }

  /** Start headword/sentence TTS from a user gesture. Prime TTS audio; never stop first. */
  const playText = (text: string, pass: 'normal' | 'slow' | 'fast') => {
    unlockMobileSpeech()
    primeMobileTtsAudio()
    const token = ++playToken.current
    // Start speak() in this turn before any state that could re-render into a stop.
    const rate =
      pass === 'slow' ? slowRate : pass === 'fast' ? Math.min(1.75, (useStore.getState().settings.rate || 1) * 1.35) : undefined
    const pending = speak(text, rate)
    setActivePass(pass === 'fast' ? 'normal' : pass)
    void pending.finally(() => {
      if (playToken.current === token) setActivePass(null)
    })
    return pending
  }

  /** Anki-style teach autoplay: normal then slow for the same headword. */
  const playLessonHeadword = (text: string) => {
    unlockMobileSpeech()
    primeMobileTtsAudio()
    const token = ++playToken.current
    setActivePass('normal')
    const pending = speakLesson(text)
    void pending.finally(() => {
      if (playToken.current === token) setActivePass(null)
    })
    return pending
  }

  const chrome = (pass: 'normal' | 'slow') => {
    // During lesson autoplay, speechUi phase drives which capsule glows.
    const phase = speechUi.phase
    const owns =
      activePass === pass ||
      (activePass === 'normal' && pass === 'normal' && (phase === 'normal' || phase === 'none')) ||
      (pass === 'slow' && phase === 'slow')
    const state = owns ? speechUi : { mode: 'idle' as const, phase: 'none' as const }
    return capsuleChrome(state, pass, pass === 'normal' ? '常速' : '慢速')
  }

  const kickTeachHeadword = (idx: number) => {
    if (!autoSpeak) return
    const target = courseTeachAutoplayText(items[idx])
    if (!target) return
    gestureKickIdx.current = idx
    void playLessonHeadword(target)
  }

  const startLesson = (opts?: { resume?: boolean; replay?: boolean }) => {
    unlockMobileSpeech()
    primeMobileTtsAudio()
    gestureSpeakDone.current = true
    if (opts?.replay || completedAlready) {
      const fresh = buildUnitPractice(unit)
      setPractice(fresh)
      setTeachIdx(0)
      setPracticeIdx(0)
      setListenPieceIdx(0)
      setListenPhase('audio')
      setListenQuestionIdx(0)
      setListenLineIdx(-1)
      setMissed([])
      setListenMissIds([])
      saveCourseProgress(clearWordsInProgress(loadCourseProgress()))
      go('teach')
      kickTeachHeadword(0)
      return
    }
    if (opts?.resume && saved) {
      go(saved.step)
      if (saved.step === 'teach') kickTeachHeadword(saved.teachIdx ?? 0)
      return
    }
    setTeachIdx(0)
    persistMid({ step: 'teach', teachIdx: 0, practiceIdx: 0, practiceItems: practice as unknown[] })
    go('teach')
    kickTeachHeadword(0)
  }

  const onPracticeFinished = (missIds: string[]) => {
    const scoredPractice = practice.filter((p) => p.kind !== 'speak').length
    const listenQ = (unit.listen ?? []).reduce((n, p) => n + (p.questions?.length ?? 0), 0)
    const scored = scoredPractice + listenQ
    const missCount = new Set([...missIds, ...listenMissIds]).size
    const stars = courseRunStars({ scored, missed: missCount })
    let next = completeUnit(loadCourseProgress(), unit.id)
    next = clearWordsInProgress(next)
    next = recordUnitStars(next, unit.id, stars)
    saveCourseProgress(next)
    setMissed(missIds)
    setRunStars(stars)
    go('recap')
  }

  const exitToStudy = () => {
    clearPlay()
    if (step === 'teach' || step === 'practice' || step === 'listen') {
      persistMid({
        step,
        teachIdx,
        practiceIdx,
        practiceItems: practice as unknown[],
        listenPieceIdx,
        listenPhase,
        listenQuestionIdx,
        listenLineIdx,
      })
    }
    nav('/study')
  }

  if (step === 'teach') {
    return (
      <TeachPane
        unit={unit}
        index={teachIdx}
        setIndex={setTeachIdx}
        chrome={chrome}
        playText={playText}
        playLessonHeadword={playLessonHeadword}
        clearPlay={clearPlay}
        gestureKickIdx={gestureKickIdx}
        onExit={exitToStudy}
        onDone={() => {
          setListenPieceIdx(0)
          setListenPhase('audio')
          setListenQuestionIdx(0)
          setListenLineIdx(-1)
          const hasListen = Array.isArray(unit.listen) && unit.listen.length > 0
          if (hasListen) {
            persistMid({
              step: 'listen',
              teachIdx,
              listenPieceIdx: 0,
              listenPhase: 'audio',
              listenQuestionIdx: 0,
              listenLineIdx: -1,
              practiceItems: practice as unknown[],
            })
            go('listen')
          } else {
            setPracticeIdx(0)
            persistMid({
              step: 'practice',
              teachIdx,
              practiceIdx: 0,
              practiceItems: practice as unknown[],
            })
            go('practice')
          }
        }}
        onAdvanceTeach={(idx) => persistMid({ step: 'teach', teachIdx: idx, practiceItems: practice as unknown[] })}
      />
    )
  }

  return (
    <div className="duo-lesson-shell p-safe bg-[var(--duo-bg)]">
      <header className="duo-lesson-top flex items-center justify-between gap-3 px-4">
        <button
          type="button"
          onClick={exitToStudy}
          className="cursor-pointer rounded-lg p-1.5 text-zinc-400 transition hover:text-zinc-700 dark:hover:text-zinc-200"
          aria-label="返回学习模式"
        >
          <X size={18} />
        </button>
        <div className="min-w-0 text-center">
          <div className="truncate text-sm font-semibold text-zinc-700 dark:text-zinc-200">{unit.title}</div>
          <div className="text-[11px] text-zinc-400">课程 · {courseTitle}</div>
        </div>
        <span className="w-8" />
      </header>

      <main className="duo-lesson-main flex flex-1 flex-col px-4">
        {step === 'cover' && (
          <section className="card flex flex-1 flex-col justify-center p-6 text-center">
            <BookOpen size={28} className="mx-auto text-duo" />
            <h1 className="mt-4 text-2xl font-bold tracking-tight">{unit.title}</h1>
            <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">{unit.hook}</p>
            {unitGoalFor(unit) !== unit.hook ? (
              <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">{unitGoalFor(unit)}</p>
            ) : null}
            {unitGrammarFocusFor(unit) !== unit.tip ? (
              <p className="mt-2 text-xs leading-relaxed text-duo-dark/80">{unitGrammarFocusFor(unit)}</p>
            ) : null}
            {(() => {
              const speakers = (unit.listen ?? []).flatMap((p) => (p.lines ?? []).map((l) => l.speaker))
              const cast = coverCastLine(charactersFromSpeakers(speakers))
              return cast ? <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">{cast}</p> : null
            })()}
            <p className="mt-2 text-xs text-zinc-400">第 {unit.order} / {courseUnitCount} 课 · {items.length} 个词{practiceLoading ? '（加载中）' : ''}</p>
            {practiceLoadError ? (
              <p className="mt-2 text-xs text-rose-600">{practiceLoadError}</p>
            ) : null}
            {unit.noteLessonId ? <PasswortNoteReader lessonId={unit.noteLessonId} /> : null}
            <button
              type="button"
              className="btn btn-gold mt-8 self-center px-8"
              disabled={practiceLoading || (Boolean(unit.practiceRemote) && items.length === 0)}
              onClick={() =>
                startLesson(
                  completedAlready
                    ? { replay: true }
                    : saved
                      ? { resume: true }
                      : undefined,
                )
              }
            >
              {completedAlready ? '再学一次' : saved ? '接着学' : '开始练习'}
            </button>
          </section>
        )}


        {step === 'listen' && unit.listen && unit.listen.length > 0 && (
          <CourseListen
            mode="pieces"
            pieces={unit.listen}
            speak={speak}
            stop={stop}
            speechUi={speechUi}
            slowRate={slowRate}
            initialPieceIdx={listenPieceIdx}
            initialPhase={listenPhase}
            initialQuestionIdx={listenQuestionIdx}
            initialLineIdx={listenLineIdx}
            onWrong={(qid) => {
              setListenMissIds((prev) => (prev.includes(qid) ? prev : [...prev, qid]))
              saveCourseProgress(addError(loadCourseProgress(), qid))
            }}
            onProgress={(snap) => {
              setListenPieceIdx(snap.listenPieceIdx)
              setListenPhase(snap.listenPhase)
              setListenQuestionIdx(snap.listenQuestionIdx)
              if (typeof snap.listenLineIdx === 'number') setListenLineIdx(snap.listenLineIdx)
              persistMid({
                step: 'listen',
                teachIdx,
                practiceItems: practice as unknown[],
                ...snap,
              })
            }}
            onComplete={() => {
              setPracticeIdx(0)
              persistMid({
                step: 'practice',
                teachIdx,
                practiceIdx: 0,
                practiceItems: practice as unknown[],
                listenPieceIdx,
                listenPhase: 'quiz',
                listenQuestionIdx,
              })
              go('practice')
            }}
          />
        )}

        {step === 'practice' && practiceLoading && (
          <p className="mt-8 text-center text-sm text-zinc-500">正在加载练习…</p>
        )}

        {step === 'practice' && !practiceLoading && (
          <PracticePane
            unit={unit}
            items={practice}
            index={practiceIdx}
            setIndex={(n) => {
              setPracticeIdx((prev) => {
                const nextIdx = typeof n === 'function' ? (n as (i: number) => number)(prev) : n
                persistMid({
                  step: 'practice',
                  teachIdx,
                  practiceIdx: nextIdx,
                  practiceItems: practice as unknown[],
                })
                return nextIdx
              })
            }}
            playText={playText}
            chrome={chrome}
            clearPlay={clearPlay}
            recordStudy={recordStudy}
            onFinished={onPracticeFinished}
          />
        )}

        {step === 'recap' && <RecapPane unit={unit} missed={missed} stars={runStars} clearPlay={clearPlay} />}
      </main>
    </div>
  )
}

function TeachPane({
  unit,
  index,
  setIndex,
  chrome,
  playText,
  playLessonHeadword,
  clearPlay,
  gestureKickIdx,
  onDone,
  onAdvanceTeach,
  onExit,
}: {
  unit: CourseUnit
  index: number
  setIndex: (n: number | ((i: number) => number)) => void
  chrome: (pass: 'normal' | 'slow') => ReturnType<typeof capsuleChrome>
  playText: (text: string, pass: 'normal' | 'slow' | 'fast') => Promise<void>
  playLessonHeadword: (text: string) => Promise<void>
  clearPlay: () => void
  gestureKickIdx: { current: number | null }
  onDone: () => void
  onAdvanceTeach?: (idx: number) => void
  onExit: () => void
}) {
  const teachItems = unit.items ?? []
  const item = teachItems[index]
  const autoSpeak = useStore((s) => s.settings.autoSpeak)
  const hasListen = Array.isArray(unit.listen) && unit.listen.length > 0
  const lastSpokenIdx = useRef<number | null>(null)
  const indexRef = useRef(index)
  indexRef.current = index

  const speakHeadword = useCallback(
    (idx: number, opts?: { force?: boolean; fromGesture?: boolean }) => {
      const target = courseTeachAutoplayText(teachItems[idx])
      if (!target) return
      const decision = decideTeachAutoplay({
        autoSpeak,
        practice: false,
        finished: false,
        nextIndex: idx,
        poolLength: teachItems.length,
      })
      // Never clearPlay/stopSpeaking here — cancel()-then-speak is silent on Safari,
      // and onSettled must not kill a 常速/慢速 tap for the same card.
      if (decision.speakIndex == null) return
      if (!opts?.force && lastSpokenIdx.current === decision.speakIndex) return
      lastSpokenIdx.current = decision.speakIndex
      void playLessonHeadword(target)
    },
    [autoSpeak, playLessonHeadword, teachItems],
  )

  useEffect(() => {
    // Cover/resume already started this index inside the click — do not stop+replay.
    if (gestureKickIdx.current === index) {
      lastSpokenIdx.current = index
      gestureKickIdx.current = null
      return
    }
    // Desktop fallback only when this index was not already kicked; never force-clear.
    speakHeadword(index)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, autoSpeak])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isShadowDialogOpen()) return
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        const cur = indexRef.current
        if (cur >= teachItems.length - 1) {
          clearPlay()
          onDone()
        } else {
          const next = cur + 1
          setIndex(next)
          onAdvanceTeach?.(next)
          speakHeadword(next, { fromGesture: true })
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        const cur = indexRef.current
        if (cur <= 0) return
        const next = cur - 1
        setIndex(next)
        onAdvanceTeach?.(next)
        speakHeadword(next, { fromGesture: true })
      } else if (e.key === 's' || e.key === 'S') {
        const it = teachItems[indexRef.current]
        if (it) {
          lastSpokenIdx.current = indexRef.current
          void playText(it.german, 'normal')
        }
      } else if (e.key === 'd' || e.key === 'D') {
        const it = teachItems[indexRef.current]
        if (it) {
          lastSpokenIdx.current = indexRef.current
          void playText(it.german, 'slow')
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [clearPlay, onAdvanceTeach, onDone, playText, setIndex, speakHeadword, teachItems])

  if (!item) return null

  const normal = chrome('normal')
  const slow = chrome('slow')
  const hint = courseTeachSwipeHint(hasListen)

  return (
    <div className="teach-shell">
      <div className="teach-top-bar">
        <button
          type="button"
          onClick={onExit}
          aria-label="关闭"
          title="关闭"
          className="teach-action-close"
        >
          <X size={15} />
        </button>
        <span className="teach-action-title">认识这些词 · {unit.title}</span>
        <span className="w-8" />
      </div>

      <div className="teach-stage">
        <TeachCardSwiper
          items={teachItems}
          index={index}
          onIndexChange={(next) => {
            setIndex(next)
            onAdvanceTeach?.(next)
            // Swipe/arrow is a user gesture — start autoplay here, not only in useEffect.
            speakHeadword(next, { fromGesture: true })
          }}
          onFinish={() => {
            clearPlay()
            onDone()
          }}
          onSettled={(settled) => {
            // Do not clearPlay; skip if this index already started (kick / swipe / 常速).
            if (lastSpokenIdx.current === settled) return
            speakHeadword(settled)
          }}
          getKey={(it) => it.id}
          renderItem={(it, i) => (
            <div className="teach-poker">
              <span className="teach-card-frac tabular-nums">
                {i + 1} / {teachItems.length}
              </span>
              <div className="teach-poker-body">
                <h2 className="px-2 text-4xl font-bold tracking-tight sm:text-5xl" lang="de">
                  {it.german}
                </h2>
                <IpaLine text={it.german} />
                <div className="teach-poker-reveal mt-4">
                  <p className="text-base text-zinc-600 dark:text-zinc-300">{it.zh}</p>
                </div>
                <div className="teach-example-slot">
                  <button
                    type="button"
                    className="w-full text-left"
                    onPointerDown={() => {
                      unlockMobileSpeech()
                      primeMobileTtsAudio()
                    }}
                    onClick={() => void playText(it.sentenceDe, 'normal')}
                    aria-label="播放例句"
                  >
                    <p className="text-lg font-medium leading-relaxed" lang="de">
                      {highlightGerman(it.sentenceDe, it.german)}
                    </p>
                    <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{it.sentenceZh}</p>
                  </button>
                </div>
              </div>
            </div>
          )}
        />
      </div>

      <div className="teach-action-bar">
        <div className="teach-capsules">
          <button
            type="button"
            className={`teach-capsule ${normal.glow ? 'transport-playing' : ''}`}
            aria-label={normal.ariaLabel}
            title={normal.ariaLabel}
            onPointerDown={() => {
              unlockMobileSpeech()
              primeMobileTtsAudio()
            }}
            onClick={() => {
              lastSpokenIdx.current = index
              void playText(item.german, 'normal')
            }}
          >
            <Volume2 size={16} />
            <span>常速</span>
            {normal.badge ? <span className="teach-audio-badge" aria-hidden /> : null}
          </button>
          <button
            type="button"
            className={`teach-capsule ${slow.glow ? 'transport-playing' : ''}`}
            aria-label={slow.ariaLabel}
            title={slow.ariaLabel}
            onPointerDown={() => {
              unlockMobileSpeech()
              primeMobileTtsAudio()
            }}
            onClick={() => {
              lastSpokenIdx.current = index
              void playText(item.german, 'slow')
            }}
          >
            <Turtle size={16} />
            <span>慢速</span>
            {slow.badge ? <span className="teach-audio-badge" aria-hidden /> : null}
          </button>
          <ShadowRead
            text={item.sentenceDe}
            label="跟读"
            capsule
            sessionKey={`course:${unit.id}:${item.id}`}
          />
        </div>
        <p className="shortcut-hint mt-0.5 text-center text-[11px] text-zinc-400 dark:text-zinc-600">
          {hint}
        </p>
      </div>
    </div>
  )
}

function PracticePane({
  unit,
  items,
  index,
  setIndex,
  playText,
  chrome,
  clearPlay,
  recordStudy,
  onFinished,
}: {
  unit: CourseUnit
  items: CoursePracticeItem[]
  index: number
  setIndex: (n: number | ((i: number) => number)) => void
  playText: (text: string, pass: 'normal' | 'slow' | 'fast') => Promise<void>
  chrome: (pass: 'normal' | 'slow') => ReturnType<typeof capsuleChrome>
  clearPlay: () => void
  recordStudy: (n?: number) => void
  onFinished: (missed: string[]) => void
}) {
  const current = items[index]
  const [typed, setTyped] = useState('')
  const [placed, setPlaced] = useState<number[]>([])
  const [status, setStatus] = useState<'idle' | 'correct' | 'wrong'>('idle')
  const [chosen, setChosen] = useState<string | null>(null)
  const [shake, setShake] = useState(false)
  const [spokenOnce, setSpokenOnce] = useState(false)
  const autoSpeak = useStore((s) => s.settings.autoSpeak)
  const [missSet, setMissSet] = useState<Set<string>>(() => new Set())
  const missRef = useRef<Set<string>>(new Set())
  const recordedRef = useRef<Set<number>>(new Set())
  const advanceTimer = useRef<number | null>(null)
  const finishedRef = useRef(false)
  const typedActions = useRef({
    correct: () => {},
    wrong: () => {},
    cont: () => {},
    replay: () => {},
  })
  const typedKeys = useCourseTypedKeys({
    resetKey: `practice:${index}:${current?.itemId ?? ''}`,
    enabled: current?.kind === 'write' || current?.kind === 'cloze',
    answer: current && (current.kind === 'write' || current.kind === 'cloze') ? current.answer : '',
    typed,
    status,
    onCorrectNow: () => typedActions.current.correct(),
    onWrong: () => typedActions.current.wrong(),
    onContinue: () => typedActions.current.cont(),
    onReplay: () => typedActions.current.replay(),
  })

  useEffect(() => {
    setTyped('')
    setPlaced([])
    setStatus('idle')
    setChosen(null)
    setShake(false)
    setSpokenOnce(false)
    // Do not clearPlay here before listen autoplay kick.
    return () => {
      if (advanceTimer.current) window.clearTimeout(advanceTimer.current)
    }
  }, [index])

  useEffect(() => {
    const item = items[index]
    if (!item || !autoSpeak) return
    if (item.kind === 'listen') {
      unlockMobileSpeech()
      primeMobileTtsAudio()
      void playText(item.promptAudio, 'normal')
      return
    }
    if (item.kind === 'speak') {
      unlockMobileSpeech()
      primeMobileTtsAudio()
      void playText(item.sentenceDe, 'normal')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, autoSpeak])

  if (!current) {
    if (!finishedRef.current) {
      finishedRef.current = true
      queueMicrotask(() => onFinished([...missRef.current]))
    }
    return null
  }

  /** 每道题首次判定即记一笔分项正确率（听/读/写），供掌握分判断；同一题不重复记。 */
  const recordLessonAnswer = (correct: boolean) => {
    if (recordedRef.current.has(index)) return
    recordedRef.current.add(index)
    const item = unit.items?.find((it) => it.id === current.itemId)
    const german =
      item?.german ??
      (current.kind === 'write' || current.kind === 'cloze'
        ? current.answer
        : current.kind === 'article'
          ? current.bareWord
          : current.kind === 'tiles'
            ? current.answer.join(' ')
            : '')
    if (!german) return
    appendAnswerEvent({
      key: `course::${german}`,
      kind: current.kind,
      correct,
      quality: correct ? 'fluent' : 'fail',
      latencyMs: 0,
      firstKeyMs: 0,
      replays: 0,
      deletions: 0,
      at: Date.now(),
    })
  }

  const markWrong = () => {
    recordLessonAnswer(false)
    setStatus('wrong')
    setShake(true)
    courseWrongHaptic()
    window.setTimeout(() => setShake(false), 420)
    missRef.current = new Set(missRef.current).add(current.itemId)
    setMissSet(new Set(missRef.current))
    const next = addError(loadCourseProgress(), current.itemId)
    saveCourseProgress(next)
    // 听力答错：高速重播原句，方便立刻对照
    if (current.kind === 'listen' && current.promptAudio) {
      void playText(current.promptAudio, 'fast')
    } else if (current.kind === 'tiles' && current.sentence?.de) {
      void playText(current.sentence.de, 'fast')
    } else if (current.kind === 'write' && current.sentence?.de) {
      void playText(current.sentence.de, 'fast')
    }
  }

  const markCorrect = () => {
    recordLessonAnswer(true)
    setStatus('correct')
    recordStudy(1)
    if (advanceTimer.current) window.clearTimeout(advanceTimer.current)
    advanceTimer.current = window.setTimeout(() => advanceIdle(), courseCorrectDelayMs())
  }
  /** COM-30: typed write/cloze correct → next immediately (no success delay). Same scoring as markCorrect. */
  const markCorrectNow = () => {
    recordLessonAnswer(true)
    recordStudy(1)
    if (advanceTimer.current) {
      window.clearTimeout(advanceTimer.current)
      advanceTimer.current = null
    }
    advanceIdle()
  }

  typedActions.current = {
    correct: markCorrectNow,
    wrong: markWrong,
    cont: () => advanceIdle(),
    replay: () => {
      if (current.kind === 'write' || current.kind === 'cloze') {
        const de = current.sentence?.de
        if (de) void playText(de, 'normal')
      }
    },
  }

  /** Reset verdict to idle in the same update as the next item (or finish). */
  const advanceIdle = () => {
    if (advanceTimer.current) {
      window.clearTimeout(advanceTimer.current)
      advanceTimer.current = null
    }
    clearPlay()
    setTyped('')
    setPlaced([])
    setChosen(null)
    setShake(false)
    setSpokenOnce(false)
    setStatus('idle')
    if (index + 1 >= items.length) {
      if (!finishedRef.current) {
        finishedRef.current = true
        onFinished([...missRef.current])
      }
    } else {
      setIndex((i) => i + 1)
    }
  }

  const correctAnswerLabel = (): string => {
    if (current.kind === 'listen' || current.kind === 'read') return current.answerZh
    if (current.kind === 'write' || current.kind === 'cloze') return current.answer
    if (current.kind === 'tiles') return current.answer.join(' ')
    if (current.kind === 'article') return current.answerArticle
    if (current.kind === 'speak') return current.sentenceDe
    return ''
  }

  const kindLabel =
    current.kind === 'listen'
      ? '听'
      : current.kind === 'read'
        ? '读'
        : current.kind === 'article'
          ? '词性'
          : current.kind === 'write'
            ? '写'
            : current.kind === 'cloze'
              ? '补缺'
              : current.kind === 'tiles'
                ? '组句'
                : '说'

    const normal = chrome('normal')
    const slow = chrome('slow')

  return (

    <section className="flex min-h-0 flex-1 flex-col">
      <div className="duo-lesson-main flex min-h-0 flex-1 flex-col px-0">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">练一练 · {kindLabel}</h2>
        <span className="text-xs tabular-nums text-zinc-400">
          {index + 1} / {items.length}
        </span>
      </div>
      <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">只练本课锁定的词句。打字区分大小写。如果只是大小写错了，会特别标出来。</p>

      <div className="card mt-4 flex flex-1 flex-col p-5">
        {current.kind === 'listen' && (
          <>
            <button
              type="button"
              className={`btn btn-gold min-h-12 w-full text-base ${normal.glow ? 'transport-playing' : ''}`}
              onClick={() => void playText(current.promptAudio, 'normal')}
            >
              <Volume2 size={18} /> 听句子
              {normal.badge && <span className="teach-audio-badge" aria-hidden />}
            </button>
            <p className="mt-4 text-sm text-zinc-500">听句子，选出句中这个词的意思。</p>
            <p className="mt-1 text-[11px] text-zinc-400">选项是单词释义，不是整句翻译。若浏览器没自动出声，点上方大按钮。</p>
            <div className={`mt-3 grid gap-2 ${shake ? 'course-answer-shake' : ''}`}>
              {current.options.map((zh) => {
                let optCls = 'card w-full p-3 text-left text-sm transition hover:border-[#58cc02]/60 disabled:opacity-60'
                if (status === 'correct' && zh === current.answerZh) optCls += ' course-answer-correct'
                if (status === 'wrong' && chosen === zh) optCls += ' course-answer-wrong'
                if (status === 'wrong' && zh === current.answerZh) optCls += ' course-answer-correct'
                return (
                  <button
                    key={zh}
                    type="button"
                    disabled={status !== 'idle'}
                    className={optCls}
                    onClick={() => {
                      setChosen(zh)
                      if (zh === current.answerZh) markCorrect()
                      else markWrong()
                    }}
                  >
                    {zh}
                  </button>
                )
              })}
            </div>
          </>
        )}

        {current.kind === 'read' && (
          <>
            <p className="text-2xl font-bold" lang="de">
              {current.promptText}
            </p>
            <p className="mt-4 text-sm text-zinc-500">选出正确的中文：</p>
            <div className={`mt-3 grid gap-2 ${shake ? 'course-answer-shake' : ''}`}>
              {current.options.map((zh) => {
                let optCls = 'card w-full p-3 text-left text-sm transition hover:border-[#58cc02]/60 disabled:opacity-60'
                if (status === 'correct' && zh === current.answerZh) optCls += ' course-answer-correct'
                if (status === 'wrong' && chosen === zh) optCls += ' course-answer-wrong'
                if (status === 'wrong' && zh === current.answerZh) optCls += ' course-answer-correct'
                return (
                  <button
                    key={zh}
                    type="button"
                    disabled={status !== 'idle'}
                    className={optCls}
                    onClick={() => {
                      setChosen(zh)
                      if (zh === current.answerZh) markCorrect()
                      else markWrong()
                    }}
                  >
                    {zh}
                  </button>
                )
              })}
            </div>
          </>
        )}


        {current.kind === 'article' && (
          <>
            <p className="text-2xl font-bold" lang="de">
              {current.bareWord}
            </p>
            <p className="mt-1 text-sm text-zinc-500">{current.zh}</p>
            <p className="mt-4 text-sm text-zinc-500">选出正确的冠词：</p>
            <div className={`mt-3 grid grid-cols-3 gap-2 ${shake ? 'course-answer-shake' : ''}`}>
              {current.options.map((art) => {
                let optCls = 'card w-full p-3 text-center text-sm font-medium transition hover:border-[#58cc02]/60 disabled:opacity-60'
                if (status === 'correct' && art === current.answerArticle) optCls += ' course-answer-correct'
                if (status === 'wrong' && chosen === art) optCls += ' course-answer-wrong'
                if (status === 'wrong' && art === current.answerArticle) optCls += ' course-answer-correct'
                return (
                  <button
                    key={art}
                    type="button"
                    disabled={status !== 'idle'}
                    className={optCls}
                    lang="de"
                    onClick={() => {
                      setChosen(art)
                      if (art === current.answerArticle) markCorrect()
                      else markWrong()
                    }}
                  >
                    {art}
                  </button>
                )
              })}
            </div>
          </>
        )}

        {current.kind === 'write' && (
          <>
            <p className="text-base text-zinc-600 dark:text-zinc-300">{current.promptZh}</p>
            <button
              type="button"
              className={`btn btn-gold mt-3 min-h-12 w-full ${normal.glow ? 'transport-playing' : ''}`}
              onClick={() => void playText(current.sentence.de, 'normal')}
            >
              <Volume2 size={16} /> 听原句
            </button>
            <input
              className={`mt-4 w-full rounded-xl border border-zinc-200 bg-white px-3 py-3 text-lg outline-none focus:border-[#58cc02] dark:border-white/10 dark:bg-zinc-900 ${
                status === 'correct' ? 'course-answer-correct' : status === 'wrong' ? 'course-answer-wrong' : ''
              } ${shake ? 'course-answer-shake' : ''}`}
              lang="de"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              ref={typedKeys.inputRef}
              value={typed}
              disabled={status !== 'idle'}
              autoComplete="off"
              enterKeyHint="done"
              onChange={(e) => typedKeys.onChange(e.target.value, setTyped)}
              onKeyDown={(e) => typedKeys.onKeyDown(e)}
              placeholder="写下德语…"
            />
            <p className="shortcut-hint mt-3 text-center text-[11px] text-zinc-400 dark:text-zinc-500" aria-hidden>
                输入正确即下一词 · Enter 判断 · Alt+R 重播
            </p>
          </>
        )}

        {current.kind === 'cloze' && (
          <>
            <p className="text-lg font-medium" lang="de">
              {current.display}
            </p>
            <p className="mt-2 text-sm text-zinc-500">提示：{current.hint}</p>
            <input
              className={`mt-4 w-full rounded-xl border border-zinc-200 bg-white px-3 py-3 text-lg outline-none focus:border-[#58cc02] dark:border-white/10 dark:bg-zinc-900 ${
                status === 'correct' ? 'course-answer-correct' : status === 'wrong' ? 'course-answer-wrong' : ''
              } ${shake ? 'course-answer-shake' : ''}`}
              lang="de"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              ref={typedKeys.inputRef}
              value={typed}
              disabled={status !== 'idle'}
              autoComplete="off"
              enterKeyHint="done"
              onChange={(e) => typedKeys.onChange(e.target.value, setTyped)}
              onKeyDown={(e) => typedKeys.onKeyDown(e)}
              placeholder="填入空缺…"
            />
            <p className="shortcut-hint mt-3 text-center text-[11px] text-zinc-400 dark:text-zinc-500" aria-hidden>
                输入正确即下一词 · Enter 判断 · Alt+R 重播
            </p>
          </>
        )}

        {current.kind === 'speak' && (
          <>
            <p className="text-xl font-semibold" lang="de">
              {current.sentenceDe}
            </p>
            <p className="mt-2 text-sm text-zinc-500">{current.sentenceZh}</p>
            <p className="mt-3 text-sm text-zinc-500">先跟读一次，再进入下一题。跟读结果只供参考，不记对错。</p>
            <div className="mt-4 space-y-2">
              <button
                type="button"
                className={`btn btn-gold min-h-12 w-full text-base ${normal.glow ? 'transport-playing' : ''}`}
                onClick={() => void playText(current.sentenceDe, 'normal')}
              >
                <Volume2 size={18} /> 常速播放示范
              </button>
              <button
                type="button"
                className={`btn btn-ghost min-h-12 w-full ${slow.glow ? 'transport-playing' : ''}`}
                onClick={() => void playText(current.sentenceDe, 'slow')}
              >
                <Turtle size={16} /> 慢速再听
              </button>
              <ShadowRead
                text={current.sentenceDe}
                label="跟读"
                sessionKey={`course-practice:${unit.id}:${current.itemId}:${index}`}
                onAttemptComplete={() => {
                  if (spokenOnce || status !== 'idle') return
                  setSpokenOnce(true)
                  // 口语练习不记分、不记错题；跟读一次后自动进入下一题
                  setStatus('correct')
                  advanceTimer.current = window.setTimeout(() => advanceIdle(), courseCorrectDelayMs())
                }}
              />
            </div>
          </>
        )}

        {current.kind === 'tiles' && (
          <>
            <p className="mb-3 flex items-center gap-2 text-sm text-zinc-500">
              <ListOrdered size={14} /> 按顺序点回单词
            </p>
            <button
              type="button"
              className={`btn btn-gold mb-3 min-h-12 w-full ${normal.glow ? 'transport-playing' : ''}`}
              onClick={() => void playText(current.sentence.de, 'normal')}
            >
              <Volume2 size={16} /> 听原句
            </button>
            <div
              className={`min-h-12 rounded-xl border border-dashed border-zinc-200 p-3 dark:border-white/10 ${
                status === 'correct' ? 'course-answer-correct' : status === 'wrong' ? 'course-answer-wrong' : ''
              } ${shake ? 'course-answer-shake' : ''}`}
            >
              <div className="flex flex-wrap gap-2">
                {placed.map((ti, pi) => (
                  <button
                    key={`p-${pi}-${ti}`}
                    type="button"
                    disabled={status !== 'idle'}
                    className="card px-3 py-2 text-sm"
                    onClick={() => {
                      if (status !== 'idle') return
                      setPlaced((prev) => prev.filter((_, j) => j !== pi))
                    }}
                  >
                    {current.tiles[ti]}
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {current.tiles.map((tile, ti) => {
                const used = placed.includes(ti)
                return (
                  <button
                    key={`t-${ti}`}
                    type="button"
                    disabled={used || status !== 'idle'}
                    className="card px-3 py-2 text-sm disabled:opacity-30"
                    onClick={() => {
                      const next = [...placed, ti]
                      setPlaced(next)
                      if (next.length === current.answer.length) {
                        const picked = next.map((i) => current.tiles[i])
                        if (gradeTileOrder(picked, current.answer)) markCorrect()
                        else markWrong()
                      }
                    }}
                  >
                    {tile}
                  </button>
                )
              })}
            </div>
            {status === 'idle' && (
              <button type="button" className="btn btn-ghost mt-3 self-start" onClick={() => setPlaced([])}>
                重置
              </button>
            )}
          </>
        )}

        {status === 'wrong' && (
          <>
            <div className="course-feedback-slot">
              <p className="font-medium text-red-500 dark:text-red-300">
                {current.kind === 'listen' || current.kind === 'read'
                  ? mcWrongHint(correctAnswerLabel(), chosen)
                  : current.kind === 'article'
                    ? articleWrongHint(current.answerArticle, current.bareWord, chosen)
                    : current.kind === 'write' || current.kind === 'cloze'
                      ? writeWrongHint(correctAnswerLabel(), typed)
                      : current.kind === 'tiles'
                        ? tilesWrongHint(correctAnswerLabel())
                        : mcWrongHint(correctAnswerLabel(), chosen)}
              </p>
              {current.kind === 'listen' && (
                <div className="mt-3 space-y-2">
                  <p className="text-base font-semibold text-zinc-800 dark:text-zinc-100" lang="de">
                    {current.promptAudio}
                  </p>
                  <p className="text-xs text-zinc-500">已用较快语速重播原句，可再听慢速对照。</p>
                  <button
                    type="button"
                    className="btn btn-ghost min-h-12 w-full"
                    onClick={() => void playText(current.promptAudio, 'slow')}
                  >
                    <Turtle size={16} /> 再听慢速
                  </button>
                </div>
              )}
              <p className="mt-1 text-sm text-zinc-500">{WRONG_ERROR_BOOK}</p>
            </div>
            {courseVerdictCta(status) === '继续' ? (
              <div className="duo-lesson-footer px-0">
                <button type="button" className="btn btn-gold min-h-12 w-full" onClick={advanceIdle}>
                  继续
                </button>
              </div>
            ) : null}
          </>
        )}
      </div>
      </div>
    </section>
  )
}

function RecapPane({
  unit,
  missed,
  stars,
  clearPlay,
}: {
  unit: CourseUnit
  missed: string[]
  stars: number
  clearPlay: () => void
}) {
  const next = nextUnitId(unit.id)
  const progress = loadCourseProgress()
  const nextUnlocked = next ? isUnitUnlocked(progress, next) : false
  const missItems = missed
    .map((id) => (unit.items ?? []).find((it) => it.id === id))
    .filter((x): x is CourseItem => Boolean(x))
  const filled = Math.max(1, Math.min(5, stars))

  return (
    <section className="flex flex-1 flex-col">
      <div className="card flex flex-1 flex-col p-6">
        <h2 className="text-xl font-bold">本课完成</h2>
        <div className="course-stars mt-3" aria-label={`本课 ${filled} / 5 星`}>
          <div className="flex items-center gap-1">
            {Array.from({ length: 5 }, (_, i) => (
              <Star
                key={i}
                size={22}
                className={i < filled ? 'fill-amber-400 text-amber-400' : 'text-zinc-300 dark:text-zinc-600'}
                aria-hidden
              />
            ))}
          </div>
          <p className="mt-1 text-sm font-medium text-duo-dark">本课 {filled} / 5 星</p>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">{unit.recap}
            {shouldOfferVerbQuest(unit) ? (
              <div className="mt-4 w-full max-w-md"><QuestBridgeBanner compact={false} /></div>
            ) : null}</p>
        <p className="mt-3 text-xs leading-relaxed text-zinc-400">{unit.tip}</p>
        <ul className="mt-5 space-y-1.5 text-sm">
          {(unit.items ?? []).map((it) => (
            <li key={it.id} className="flex justify-between gap-3">
              <span lang="de" className="font-medium">
                {it.german}
              </span>
              <span className="text-zinc-500">{it.zh}</span>
            </li>
          ))}
        </ul>
        {missItems.length > 0 && (
          <div className="mt-5 rounded-xl border border-[#58cc02]/40 bg-duo-soft p-3">
            <p className="text-sm font-medium text-duo-dark">本课错过：</p>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">
              {missItems.map((m) => m.german).join(' · ')}
            </p>
          </div>
        )}
        <div className="duo-lesson-footer mt-auto flex flex-col gap-2">
          {next && nextUnlocked ? (
            <Link to={`/course/${next}`} className="btn btn-gold w-full" onClick={clearPlay}>
              下一课
            </Link>
          ) : null}
          {missItems.length > 0 && (
            <Link
              to="/course/errors"
              className={`w-full ${next && nextUnlocked ? 'btn btn-ghost border border-[#58cc02]/40' : 'btn btn-gold'}`}
              onClick={clearPlay}
            >
              先练错题
            </Link>
          )}
          <Link to="/study" className="btn btn-ghost w-full" onClick={clearPlay}>
            返回学习模式
          </Link>
        </div>
      </div>
    </section>
  )
}

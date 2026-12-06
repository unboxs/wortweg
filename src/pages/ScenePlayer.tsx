import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Check, Link2, ListOrdered, MapPin, TextCursorInput, Turtle, Volume2, X } from 'lucide-react'
import { SCENES, sceneById, type Scene, type SceneStep } from '../data/scenes'
import { ShadowRead } from '../components/ShadowRead'
import { SceneHighlight } from '../components/SceneHighlight'
import { useSpeech } from '../hooks/useSpeech'
import { useStore } from '../store'
import {
  gradeCloze,
  gradeMatch,
  gradeTileOrder,
  makeMatchRound,
  type MatchRound,
} from '../lib/practice-games'
import {
  phraseSourceLine,
  sceneMatchPairs,
  scenePracticeQueue,
  speakablePhrase,
  type ScenePracticeItem,
} from '../lib/scenes'
import { capsuleChrome } from '../lib/teach-playback-ui'
import { unlockMobileSpeech } from '../lib/tts'
import CharacterAvatar from '../components/CharacterAvatar'
import { characterForSpeaker, coverCastLine, charactersFromSpeakers, displayNameForResolve } from '../data/characters'
import { addError, completeUnit, loadCourseProgress, nextUnitId, saveCourseProgress, isUnitUnlocked } from '../lib/course-progress'
import { unitById } from '../data/courses/a1-path'
import { isShadowDialogOpen } from '../lib/shadow-session'
import CourseListen from '../components/CourseListen'

/**
 * 生活场景播放器：封面 → 对话 → 看看这些词 → 练一练 → 收束。
 * 复用现有 TTS / 跟读 / 补缺 / 组句 / 连线逻辑，不另起音频栈。
 */

type PracticePhase = 'match' | 'drills' | 'done'

export default function ScenePlayer() {
  const { id } = useParams<{ id: string }>()
  const scene = sceneById(id)
  if (!scene) return <Navigate to="/study" replace />
  return <SceneFlow scene={scene} />
}

function SceneFlow({ scene }: { scene: Scene }) {
  const nav = useNavigate()
  const [search] = useSearchParams()
  const courseUnitId = search.get('courseUnit')
  const courseUnit = courseUnitId ? unitById(courseUnitId) : undefined
  const [step, setStep] = useState<SceneStep>('cover')
  const { speak, stop, speechUi } = useSpeech()
  const slowRate = useStore((s) => s.settings.slowRate)
  const recordStudy = useStore((s) => s.recordStudy)
  const playToken = useRef(0)
  const [activeLineId, setActiveLineId] = useState<string | null>(null)
  const [activePass, setActivePass] = useState<'normal' | 'slow' | 'all' | null>(null)
  const markedRef = useRef(false)

  const other = SCENES.find((s) => s.id !== scene.id)

  const markCourseComplete = () => {
    if (!courseUnitId || markedRef.current) return
    markedRef.current = true
    const next = completeUnit(loadCourseProgress(), courseUnitId)
    saveCourseProgress(next)
  }

  const clearPlay = useCallback(() => {
    playToken.current += 1
    setActiveLineId(null)
    setActivePass(null)
    stop()
  }, [stop])

  useEffect(() => () => clearPlay(), [clearPlay])

  // 换步时停掉朗读与跟读相关播放
  useEffect(() => {
    clearPlay()
  }, [step, scene.id, clearPlay])

  const go = (next: SceneStep) => {
    if (isShadowDialogOpen()) return
    clearPlay()
    setStep(next)
  }

  const playText = async (text: string, pass: 'normal' | 'slow', lineId?: string) => {
    unlockMobileSpeech()
    const token = ++playToken.current
    setActiveLineId(lineId ?? null)
    setActivePass(pass)
    try {
      await speak(text, pass === 'slow' ? slowRate : undefined)
    } finally {
      if (playToken.current === token) {
        setActiveLineId(null)
        setActivePass(null)
      }
    }
  }

  const playWholeDialogue = async () => {
    unlockMobileSpeech()
    const token = ++playToken.current
    setActivePass('all')
    try {
      for (const line of scene.lines) {
        if (playToken.current !== token) return
        setActiveLineId(line.id)
        await speak(line.de)
        if (playToken.current !== token) return
      }
    } finally {
      if (playToken.current === token) {
        setActiveLineId(null)
        setActivePass(null)
      }
    }
  }

  const lineChrome = (lineId: string, pass: 'normal' | 'slow') => {
    const owns = activeLineId === lineId && activePass === pass
    const state = owns
      ? speechUi
      : { mode: 'idle' as const, phase: 'none' as const }
    return capsuleChrome(state, pass, pass === 'normal' ? '常速' : '慢速')
  }

  const allChrome = (() => {
    const owns = activePass === 'all'
    const state = owns ? speechUi : { mode: 'idle' as const, phase: 'none' as const }
    return capsuleChrome(state, 'normal', '播放整段对话')
  })()

  return (
    <div className="p-safe mx-auto flex min-h-dvh w-full max-w-lg flex-col bg-zinc-50 dark:bg-[#0c0c0e]">
      <header className="flex items-center justify-between gap-3 px-4 pt-3">
        <button
          type="button"
          onClick={() => {
            clearPlay()
            if (courseUnitId && step === 'recap') markCourseComplete()
            nav('/study')
          }}
          className="cursor-pointer rounded-lg p-1.5 text-zinc-400 transition hover:text-zinc-700 dark:hover:text-zinc-200"
          aria-label="返回学习模式"
        >
          <X size={18} />
        </button>
        <div className="min-w-0 text-center">
          <div className="truncate text-sm font-semibold text-zinc-700 dark:text-zinc-200">{scene.title}</div>
          <div className="text-[11px] text-zinc-400">生活场景</div>
        </div>
        <span className="w-8" />
      </header>

      <main className="flex flex-1 flex-col px-4 pb-8 pt-4">
        {step === 'cover' && (
          <section className="card flex flex-1 flex-col justify-center p-6 text-center">
            <MapPin size={28} className="mx-auto text-amber-500 dark:text-amber-300" />
            <h1 className="mt-4 text-2xl font-bold tracking-tight">{scene.title}</h1>
            <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">{scene.hook}</p>
            <button type="button" className="btn btn-gold mt-8 self-center px-8" onClick={() => go('dialogue')}>
              开始
            </button>
          </section>
        )}

        {step === 'dialogue' && (
          <section className="flex flex-1 flex-col">
            <p className="text-sm text-zinc-500 dark:text-zinc-400">{scene.hook}</p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                className={`btn btn-gold h-10 ${allChrome.glow ? 'transport-playing' : ''}`}
                aria-label={allChrome.ariaLabel}
                title={allChrome.ariaLabel}
                onClick={() => void playWholeDialogue()}
              >
                <Volume2 size={15} /> 听整段对话
                {allChrome.badge && <span className="teach-audio-badge" aria-hidden />}
              </button>
              <button type="button" className="btn btn-ghost h-10" onClick={clearPlay}>
                停止
              </button>
            </div>

            <ul className="mt-5 space-y-3">
              {scene.lines.map((line) => {
                const normal = lineChrome(line.id, 'normal')
                const slow = lineChrome(line.id, 'slow')
                return (
                  <li key={line.id} className="card p-4">
                    {(() => {
                      const resolve = characterForSpeaker(line.speaker, { sceneId: scene.id })
                      const display = displayNameForResolve(resolve)
                      return (
                        <div className="listen-speaker-row mb-1">
                          <CharacterAvatar resolve={resolve} size={32} />
                          <div className="text-[11px] font-medium text-amber-600 dark:text-amber-300">{display}</div>
                        </div>
                      )
                    })()}
                    <p
                      lang="de"
                      className={`mt-1 text-base font-medium leading-relaxed ${
                        activeLineId === line.id ? 'example-playing' : 'text-zinc-800 dark:text-zinc-100'
                      }`}
                    >
                      {line.de}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        className={`teach-capsule !min-w-0 px-3 ${normal.glow ? 'transport-playing' : ''}`}
                        aria-label={normal.ariaLabel}
                        title={normal.ariaLabel}
                        onPointerDown={() => unlockMobileSpeech()}
                        onClick={() => void playText(line.de, 'normal', line.id)}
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
                        onClick={() => void playText(line.de, 'slow', line.id)}
                      >
                        <Turtle size={14} /> 慢速
                        {slow.badge && <span className="teach-audio-badge" aria-hidden />}
                      </button>
                      <ShadowRead text={line.de} label="跟读" compact sessionKey={`${scene.id}:${line.id}`} />
                    </div>
                  </li>
                )
              })}
            </ul>

            <p className="mt-4 text-center text-xs text-zinc-400">{scene.tip}</p>
            <button
              type="button"
              className="btn btn-gold mt-6 w-full"
              onClick={() =>
                go(
                  courseUnit?.listenQuestions && courseUnit.listenQuestions.length > 0
                    ? 'listen'
                    : 'phrases',
                )
              }
            >
              {courseUnit?.listenQuestions && courseUnit.listenQuestions.length > 0
                ? '听一听'
                : '看看这些词'}
            </button>
          </section>
        )}

        {step === 'listen' && courseUnit?.listenQuestions && courseUnit.listenQuestions.length > 0 && (
          <CourseListen
            mode="scene"
            questions={courseUnit.listenQuestions}
            lines={scene.lines.map((l) => ({
              id: l.id,
              speaker: l.speaker,
              de: l.de,
              zh: '',
            }))}
            speak={speak}
            stop={stop}
            speechUi={speechUi}
            slowRate={slowRate}
            onWrong={(qid) => {
              saveCourseProgress(addError(loadCourseProgress(), qid))
            }}
            onComplete={() => go('phrases')}
          />
        )}

        {step === 'phrases' && (
          <section className="flex flex-1 flex-col">
            <h2 className="text-lg font-semibold">看看这些词</h2>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">都来自刚才的对话，点开可以听和跟读。</p>
            <ul className="mt-4 space-y-3">
              {scene.phrases.map((phrase) => {
                const line = phraseSourceLine(scene, phrase)
                const speakDe = speakablePhrase(phrase.de)
                const normal = lineChrome(`phrase:${phrase.id}`, 'normal')
                const slow = lineChrome(`phrase:${phrase.id}`, 'slow')
                return (
                  <li key={phrase.id} className="card p-4">
                    <div lang="de" className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
                      {phrase.de}
                    </div>
                    <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">{phrase.zh}</p>
                    {line && (
                      <p className="mt-2 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
                        <span className="mr-2 text-[11px] text-amber-600 dark:text-amber-300">{line.speaker}</span>
                        <SceneHighlight line={line.de} highlight={phrase.highlight} />
                      </p>
                    )}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        className={`teach-capsule !min-w-0 px-3 ${normal.glow ? 'transport-playing' : ''}`}
                        aria-label={normal.ariaLabel}
                        title={normal.ariaLabel}
                        onPointerDown={() => unlockMobileSpeech()}
                        onClick={() => void playText(speakDe, 'normal', `phrase:${phrase.id}`)}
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
                        onClick={() => void playText(speakDe, 'slow', `phrase:${phrase.id}`)}
                      >
                        <Turtle size={14} /> 慢速
                        {slow.badge && <span className="teach-audio-badge" aria-hidden />}
                      </button>
                      {line && (
                        <>
                          <button
                            type="button"
                            className="btn btn-ghost h-9 px-3 text-xs"
                            onPointerDown={() => unlockMobileSpeech()}
                            onClick={() => void playText(line.de, 'normal', line.id)}
                          >
                            听原句
                          </button>
                          <ShadowRead
                            text={speakDe}
                            label="跟读"
                            compact
                            sessionKey={`${scene.id}:phrase:${phrase.id}`}
                          />
                          <ShadowRead
                            text={line.de}
                            label="跟读原句"
                            compact
                            sessionKey={`${scene.id}:phrase-line:${phrase.id}`}
                          />
                        </>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
            <button type="button" className="btn btn-gold mt-6 w-full" onClick={() => go('practice')}>
              练一练
            </button>
          </section>
        )}

        {step === 'practice' && (
          <ScenePractice
            scene={scene}
            onDone={() => go('recap')}
            onExit={() => go('phrases')}
            recordStudy={recordStudy}
            playText={playText}
            clearPlay={clearPlay}
          />
        )}

        {step === 'recap' && (
          <section className="card flex flex-1 flex-col justify-center p-6 text-center">
            <h2 className="text-xl font-bold tracking-tight">先练到这里</h2>
            <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
              {courseUnit?.recap ?? scene.recap}
            </p>
            <p className="mt-4 text-xs text-zinc-400">{courseUnit?.tip ?? scene.tip}</p>
            <div className="mt-8 flex flex-col gap-2">
              {courseUnitId ? (
                <>
                  <button
                    type="button"
                    className="btn btn-gold w-full"
                    onClick={() => {
                      clearPlay()
                      markCourseComplete()
                      const progress = loadCourseProgress()
                      const nextId = nextUnitId(courseUnitId)
                      if (nextId && isUnitUnlocked(progress, nextId)) {
                        nav(`/course/${nextId}`)
                      } else {
                        nav('/study')
                      }
                    }}
                  >
                    完成本课
                  </button>
                  <Link to="/study" className="btn btn-ghost w-full" onClick={() => { clearPlay(); markCourseComplete() }}>
                    返回学习模式
                  </Link>
                </>
              ) : (
                <>
                  <Link to="/study" className="btn btn-gold w-full" onClick={clearPlay}>
                    回到学习模式
                  </Link>
                  {other && (
                    <Link to={`/scene/${other.id}`} className="btn btn-ghost w-full" onClick={clearPlay}>
                      去「{other.title}」
                    </Link>
                  )}
                </>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  )
}

function ScenePractice({
  scene,
  onDone,
  onExit,
  recordStudy,
  playText,
  clearPlay,
}: {
  scene: Scene
  onDone: () => void
  onExit: () => void
  recordStudy: (n?: number) => void
  playText: (text: string, pass: 'normal' | 'slow', lineId?: string) => Promise<void>
  clearPlay: () => void
}) {
  const [phase, setPhase] = useState<PracticePhase>('match')
  const pairs = useMemo(() => sceneMatchPairs(scene), [scene])
  const drills = useMemo(() => scenePracticeQueue(scene), [scene])
  const [round, setRound] = useState<MatchRound | null>(null)
  const [locked, setLocked] = useState<Set<string>>(new Set())
  const [selWord, setSelWord] = useState<string | null>(null)
  const [wrongZh, setWrongZh] = useState<string | null>(null)
  const [drillIndex, setDrillIndex] = useState(0)
  const [typed, setTyped] = useState('')
  const [placedIdx, setPlacedIdx] = useState<number[]>([])
  const [feedback, setFeedback] = useState('')
  const [revealed, setRevealed] = useState(false)
  const [wrong, setWrong] = useState(false)

  useEffect(() => {
    setRound(makeMatchRound(pairs, []))
    setLocked(new Set())
    setSelWord(null)
    setWrongZh(null)
    if (pairs.length >= 2) setPhase('match')
    else if (drills.length > 0) setPhase('drills')
    else onDone()
    setDrillIndex(0)
    setTyped('')
    setPlacedIdx([])
    setFeedback('')
    setRevealed(false)
    setWrong(false)
  }, [scene.id, pairs, drills.length])


  const current: ScenePracticeItem | null =
    phase === 'drills' && drillIndex < drills.length ? drills[drillIndex] : null

  const skipDrill = () => {
    clearPlay()
    setTyped('')
    setPlacedIdx([])
    setFeedback('')
    setRevealed(false)
    setWrong(false)
    if (drillIndex + 1 >= drills.length) onDone()
    else setDrillIndex((i) => i + 1)
  }

  const finishMatch = () => {
    clearPlay()
    if (drills.length === 0) onDone()
    else {
      setPhase('drills')
      setDrillIndex(0)
    }
  }

  const tapWord = (g: string) => {
    if (!round || locked.has(g)) return
    setSelWord(g === selWord ? null : g)
    setWrongZh(null)
  }

  const tapZh = (zh: string) => {
    if (!round || !selWord) return
    const result = gradeMatch(selWord, zh, round.pairs)
    if (result === 'correct') {
      const word = selWord
      const willComplete = locked.size + 1 === round.pairs.length
      setLocked((prev) => new Set(prev).add(word))
      setSelWord(null)
      recordStudy(1)
      if (willComplete) {
        // stay on complete UI
      }
    } else if (result === 'wrong') {
      setWrongZh(zh)
      window.setTimeout(() => setWrongZh(null), 550)
      setSelWord(null)
    }
  }

  const submitCloze = () => {
    if (!current || current.kind !== 'cloze' || revealed) return
    if (gradeCloze(typed, current.answer)) {
      setRevealed(true)
      setFeedback('')
      setWrong(false)
      recordStudy(1)
      window.setTimeout(skipDrill, 700)
    } else {
      setWrong(true)
      setFeedback('再试一次，大小写要一致。')
    }
  }

  const tapTile = (i: number) => {
    if (!current || current.kind !== 'listen' || revealed || placedIdx.includes(i)) return
    const next = [...placedIdx, i]
    setPlacedIdx(next)
    setWrong(false)
    setFeedback('')
    if (next.length !== current.answer.length) return
    const picked = next.map((idx) => current.tiles[idx])
    if (gradeTileOrder(picked, current.answer)) {
      setRevealed(true)
      recordStudy(1)
      window.setTimeout(skipDrill, 700)
    } else {
      setWrong(true)
      setFeedback('顺序不对，点掉重排，或跳过此题。')
    }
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

  if (phase === 'match' && round) {
    const complete = locked.size === round.pairs.length
    return (
      <section className="flex flex-1 flex-col">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Link2 size={16} className="text-amber-500 dark:text-amber-300" /> 练一练 · 连线
          </h2>
          <button type="button" className="btn btn-ghost h-9" onClick={onExit}>
            返回
          </button>
        </div>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">只练本场景里的短语和中文释义。</p>
        {complete ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
            <p className="text-lg font-semibold text-emerald-600 dark:text-emerald-400">连线完成</p>
            <button type="button" className="btn btn-gold" onClick={finishMatch}>
              继续补缺 / 组句
            </button>
          </div>
        ) : (
          <div className="mt-5 grid flex-1 grid-cols-2 content-start gap-2">
            <div className="space-y-2">
              {round.left.map((p) => (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => tapWord(p.german)}
                  className={`${cellCls(locked.has(p.german) ? 'locked' : selWord === p.german ? 'sel' : 'idle')} block w-full`}
                >
                  {p.german}
                </button>
              ))}
            </div>
            <div className="space-y-2">
              {round.right.map((zh) => {
                const pairZh = round.pairs.find((p) => p.zh === zh)
                const isLocked = pairZh ? locked.has(pairZh.german) : false
                return (
                  <button
                    type="button"
                    key={zh}
                    onClick={() => tapZh(zh)}
                    className={`${cellCls(isLocked ? 'locked' : wrongZh === zh ? 'wrong' : 'idle')} block w-full`}
                  >
                    {zh}
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </section>
    )
  }

  if (phase === 'drills' && current) {
    const title =
      current.kind === 'cloze' ? (
        <span className="inline-flex items-center gap-2">
          <TextCursorInput size={16} className="text-amber-500 dark:text-amber-300" /> 练一练 · 补缺
        </span>
      ) : (
        <span className="inline-flex items-center gap-2">
          <ListOrdered size={16} className="text-amber-500 dark:text-amber-300" /> 练一练 · 组句
        </span>
      )

    return (
      <section className="flex flex-1 flex-col">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">{title}</h2>
          <span className="text-xs tabular-nums text-zinc-400">
            {drillIndex + 1}/{drills.length}
          </span>
        </div>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">句子全部来自本场景对话。</p>

        {current.kind === 'cloze' && (
          <div className="mt-6 flex flex-1 flex-col items-center text-center">
            <p className="text-sm text-zinc-500 dark:text-zinc-400">{current.hint}</p>
            <h3 className="mt-3 px-2 font-mono text-2xl font-semibold leading-relaxed">
              {revealed ? current.sentence.de : current.display}
            </h3>
            <div className="mt-4 flex items-center gap-3">
              <button type="button" className="btn btn-ghost h-11 w-11 rounded-full px-0" onClick={() => void playText(current.sentence.de, 'normal')}>
                <Volume2 size={18} />
              </button>
              <button type="button" className="btn btn-ghost h-11 w-11 rounded-full px-0" onClick={() => void playText(current.sentence.de, 'slow')}>
                <Turtle size={17} />
              </button>
            </div>
            <div className="mx-auto mt-6 w-full max-w-xs">
              <input
                autoFocus
                lang="de"
                className={`input text-center font-mono text-base ${wrong ? 'border-red-400 dark:border-red-500/60' : ''}`}
                placeholder="把空缺的词填上…"
                value={typed}
                disabled={revealed}
                onChange={(e) => {
                  setTyped(e.target.value)
                  setWrong(false)
                  setFeedback('')
                }}
                onKeyDown={(e) => e.key === 'Enter' && submitCloze()}
              />
              <button type="button" className="btn btn-gold mt-3 w-full" onClick={submitCloze} disabled={revealed}>
                确定
              </button>
              <button type="button" className="btn btn-ghost mt-2 w-full" onClick={skipDrill}>
                跳过此题
              </button>
            </div>
            {feedback && <p className="mt-4 text-base font-medium text-red-600 dark:text-red-300">{feedback}</p>}
            {revealed && (
              <div className="mt-4 flex items-center justify-center gap-2 text-emerald-600 dark:text-emerald-400">
                <Check size={18} />
                <span className="font-medium">{current.answer}</span>
              </div>
            )}
          </div>
        )}

        {current.kind === 'listen' && (
          <div className="mt-6 flex flex-1 flex-col items-center text-center">
            <p className="text-sm text-zinc-600 dark:text-zinc-300">
              {revealed ? current.sentence.de : '先听例句，再按正确顺序点词组句'}
            </p>
            <div className="mt-4 flex items-center gap-3">
              <button type="button" className="btn btn-ghost h-11 w-11 rounded-full px-0" onClick={() => void playText(current.sentence.de, 'normal')}>
                <Volume2 size={18} />
              </button>
              <button type="button" className="btn btn-ghost h-11 w-11 rounded-full px-0" onClick={() => void playText(current.sentence.de, 'slow')}>
                <Turtle size={17} />
              </button>
            </div>
            <div
              className={`mx-auto mt-5 flex min-h-16 w-full max-w-lg flex-wrap items-center justify-center gap-2 rounded-2xl border p-3 ${
                wrong ? 'border-red-400 dark:border-red-500/60' : 'border-zinc-200 dark:border-white/10'
              }`}
            >
              {placedIdx.length === 0 && !revealed && (
                <span className="text-xs text-zinc-300 dark:text-zinc-600">点的词会出现在这里</span>
              )}
              {placedIdx.map((i) => (
                <button
                  type="button"
                  key={`p-${i}`}
                  onClick={() => setPlacedIdx((prev) => prev.filter((x) => x !== i))}
                  className="chip border border-amber-400/50 bg-amber-400/10 font-mono text-amber-600 dark:text-amber-300"
                >
                  {current.tiles[i]}
                </button>
              ))}
            </div>
            {!revealed && (
              <div className="mx-auto mt-4 flex max-w-lg flex-wrap items-center justify-center gap-2">
                {current.tiles.map((tile, i) => {
                  const used = placedIdx.includes(i)
                  return (
                    <button
                      type="button"
                      key={`t-${i}`}
                      disabled={used}
                      onClick={() => tapTile(i)}
                      className={`chip border font-mono ${
                        used
                          ? 'cursor-default border-zinc-200 text-zinc-300 dark:border-white/10 dark:text-zinc-600'
                          : 'border-zinc-200 text-zinc-600 hover:border-amber-400/60 dark:border-white/10 dark:text-zinc-300'
                      }`}
                    >
                      {tile}
                    </button>
                  )
                })}
              </div>
            )}
            <button type="button" className="btn btn-ghost mt-4" onClick={skipDrill}>
              跳过此题
            </button>
            {feedback && <p className="mt-4 text-base font-medium text-red-600 dark:text-red-300">{feedback}</p>}
            {revealed && (
              <div className="mt-4 flex items-center justify-center gap-2 text-emerald-600 dark:text-emerald-400">
                <Check size={18} />
                <span className="font-medium">正确</span>
              </div>
            )}
          </div>
        )}
      </section>
    )
  }

  return (
    <section className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
      <p className="text-sm text-zinc-500">本场景练习已完成</p>
      <button type="button" className="btn btn-gold" onClick={onDone}>
        继续
      </button>
    </section>
  )
}

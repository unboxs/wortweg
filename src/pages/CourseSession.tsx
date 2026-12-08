// src/pages/CourseSession.tsx
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BookOpen, ListOrdered, Volume2, X } from 'lucide-react'
import { A1_COURSE, findItemRef, findListenRef, type ListenRef } from '../data/courses/a1-path'
import { sceneById } from '../data/scenes'
import type { ListenLine, ListenQuestion } from '../data/courses/types'
import { ShadowRead } from '../components/ShadowRead'
import { useSpeech } from '../hooks/useSpeech'
import { useStore } from '../store'
import { shuffle } from '../lib/exercises'
import { transcribed } from '../lib/exercises'
import {
  dueItems,
  loadCourseProgress,
  recentReviewItems,
  recordReviewCorrect,
  resolveErrorCorrect,
  resolveErrorWrong,
  saveCourseProgress,
  unresolvedErrors,
} from '../lib/course-progress'
import { buildItemsPractice, type CoursePracticeItem } from '../lib/course-practice'
import { gradeCloze, gradeTileOrder } from '../lib/practice-games'
import { capsuleChrome } from '../lib/teach-playback-ui'
import { primeMobileTtsAudio, unlockMobileSpeech } from '../lib/tts'
import { courseCorrectDelayMs, courseVerdictCta } from '../lib/course-verdict'
import { articleWrongHint, courseWrongHaptic, mcWrongHint, writeWrongHint, tilesWrongHint, WRONG_ERROR_BOOK } from '../lib/course-feedback'

type Mode = 'review' | 'errors'

export default function CourseSession({ mode }: { mode: Mode }) {
  const nav = useNavigate()
  const progress = loadCourseProgress()
  const lists = useStore((s) => s.lists)
  const mastered = useMemo(
    () => lists.flatMap((l) => l.entries).filter((e) => e.mastered),
    [lists],
  )

  type SessionCard =
    | { kind: 'practice'; item: CoursePracticeItem }
    | { kind: 'listen-error'; ref: ListenRef; lines: ListenLine[] }

  const cards = useMemo((): SessionCard[] => {
    if (mode === 'errors') {
      const out: SessionCard[] = []
      for (const e of unresolvedErrors(progress)) {
        const listen = findListenRef(e.itemId)
        if (listen) {
          let lines: ListenLine[] = []
          if (listen.kind === 'piece') {
            lines = listen.lines
          } else {
            const scene = sceneById(listen.sceneId)
            lines = (scene?.lines ?? []).map((l) => ({
              id: l.id,
              speaker: l.speaker,
              de: l.de,
              zh: '',
            }))
          }
          out.push({ kind: 'listen-error', ref: listen, lines })
          continue
        }
        const practice = buildItemsPractice([e.itemId])
        if (practice[0]) out.push({ kind: 'practice', item: practice[0] })
      }
      return out
    }
    const due = dueItems(progress)
    const itemIds = due.length > 0 ? due : recentReviewItems(progress, 12)
    const courseItems = buildItemsPractice(itemIds)
    const extra = shuffle(mastered)
      .slice(0, 6)
      .map((e) => {
        const options = shuffle(
          [e.zh, ...mastered.map((m) => m.zh).filter((z) => z !== e.zh)].slice(0, 4),
        )
        return {
          kind: 'read' as const,
          itemId: `mastered:${e.german}`,
          promptText: e.german,
          options: options.length >= 2 ? options : [e.zh, '（无干扰）'],
          answerZh: e.zh,
          sentence: { de: e.german, zh: e.zh },
        }
      })
    return shuffle([...courseItems, ...extra]).map((item) => ({ kind: 'practice' as const, item }))
  }, [mode, mastered])
  const [index, setIndex] = useState(0)
  const [typed, setTyped] = useState('')
  const [placed, setPlaced] = useState<number[]>([])
  const [status, setStatus] = useState<'idle' | 'correct' | 'wrong'>('idle')
  const [chosen, setChosen] = useState<string | null>(null)
  const [spokenOnce, setSpokenOnce] = useState(false)
  const { speak, stop, speechUi } = useSpeech()
  const recordStudy = useStore((s) => s.recordStudy)
  const playToken = useRef(0)
  const [activePass, setActivePass] = useState<'normal' | 'slow' | null>(null)
  const advanceTimer = useRef<number | null>(null)

  const clearPlay = () => {
    playToken.current += 1
    setActivePass(null)
    stop()
  }

  useEffect(() => () => clearPlay(), [])
  useEffect(() => {
    setTyped('')
    setPlaced([])
    setStatus('idle')
    setChosen(null)
    setSpokenOnce(false)
    clearPlay()
    return () => {
      if (advanceTimer.current) window.clearTimeout(advanceTimer.current)
    }
  }, [index])

  const playText = async (text: string, pass: 'normal' | 'slow' | 'fast' = 'normal') => {
    unlockMobileSpeech()
    primeMobileTtsAudio()
    const token = ++playToken.current
    const settings = useStore.getState().settings
    const rate =
      pass === 'slow'
        ? settings.slowRate
        : pass === 'fast'
          ? Math.min(1.75, (settings.rate || 1) * 1.35)
          : undefined
    setActivePass(pass === 'fast' ? 'normal' : pass === 'slow' ? 'slow' : 'normal')
    try {
      await speak(text, rate)
    } finally {
      if (playToken.current === token) setActivePass(null)
    }
  }

  const title = mode === 'errors' ? '错题本' : '复习'
  const emptyLine =
    mode === 'errors' ? '暂时没有未解决的错题。' : '现在没有需要复习的词，继续往下学吧。'

  if (cards.length === 0) {
    return (
      <div className="duo-lesson-shell p-safe flex min-h-dvh w-full flex-col bg-[var(--duo-bg)]">
        <header className="duo-lesson-top flex items-center justify-between gap-3">
          <button type="button" onClick={() => nav('/study')} className="rounded-lg p-1.5 text-zinc-400" aria-label="返回">
            <X size={18} />
          </button>
          <div className="text-sm font-semibold">{title}</div>
          <span className="w-8" />
        </header>
        <main className="duo-lesson-main flex flex-1 flex-col items-center justify-center text-center">
          <BookOpen className="text-duo" size={28} />
          <p className="mt-4 text-sm text-zinc-600 dark:text-zinc-300">{emptyLine}</p>
        </main>
        <div className="duo-lesson-footer">
          <Link to="/study" className="btn btn-gold w-full">
            返回学习模式
          </Link>
        </div>
      </div>
    )
  }

  const card = cards[index]
  const normal = capsuleChrome(
    activePass === 'normal' ? speechUi : { mode: 'idle', phase: 'none' },
    'normal',
    '常速'
  )

  const currentId = () => {
    if (!card) return ''
    if (card.kind === 'listen-error') return card.ref.question.id
    return card.item.itemId
  }

  const applyResult = (ok: boolean) => {
    const id = currentId()
    if (id.startsWith('mastered:')) {
      if (ok) recordStudy(1)
      return
    }
    if (mode === 'errors') {
      const next = ok ? resolveErrorCorrect(loadCourseProgress(), id) : resolveErrorWrong(loadCourseProgress(), id)
      saveCourseProgress(next)
    } else {
      const next = ok
        ? recordReviewCorrect(loadCourseProgress(), id)
        : resolveErrorWrong(loadCourseProgress(), id)
      saveCourseProgress(next)
    }
    if (ok) recordStudy(1)
  }

  const markCorrect = () => {
    setStatus('correct')
    applyResult(true)
    if (advanceTimer.current) window.clearTimeout(advanceTimer.current)
    advanceTimer.current = window.setTimeout(() => advanceIdle(), courseCorrectDelayMs())
  }
  const markWrong = () => {
    setStatus('wrong')
    courseWrongHaptic()
    applyResult(false)
    const item = card?.kind === 'practice' ? card.item : null
    if (item?.kind === 'listen' && item.promptAudio) void playText(item.promptAudio, 'fast')
    if (card?.kind === 'listen-error' && card.lines?.[0]?.de) void playText(card.lines[0].de, 'fast')
  }

  /** Idle + next card in one update — correct has no CTA; wrong uses 继续. */
  const advanceIdle = () => {
    if (advanceTimer.current) {
      window.clearTimeout(advanceTimer.current)
      advanceTimer.current = null
    }
    clearPlay()
    setTyped('')
    setPlaced([])
    setChosen(null)
    setSpokenOnce(false)
    setStatus('idle')
    if (index + 1 >= cards.length) nav('/study')
    else setIndex((i) => i + 1)
  }

  const correctLabel = () => {
    if (!card) return ''
    if (card.kind === 'listen-error') {
      const q = card.ref.question
      return q.options.find((o) => o.id === q.answerId)?.text ?? q.answerId
    }
    const current = card.item
    if (current.kind === 'listen' || current.kind === 'read') return current.answerZh
    if (current.kind === 'write' || current.kind === 'cloze') return current.answer
    if (current.kind === 'tiles') return current.answer.join(' ')
    if (current.kind === 'article') return current.answerArticle
    if (current.kind === 'speak') return current.sentenceDe
    return ''
  }

  const ref =
    card?.kind === 'listen-error'
      ? { unit: card.ref.unit }
      : card
        ? findItemRef(card.item.itemId)
        : undefined

  const current = card?.kind === 'practice' ? card.item : null
  const showSubmit = (current?.kind === 'write' || current?.kind === 'cloze') && status === 'idle'
  const showContinue = status === 'wrong' && courseVerdictCta(status) === '继续'

  const submitTyped = () => {
    if (!current) return
    if (current.kind === 'write') {
      transcribed(typed, current.answer) ? markCorrect() : markWrong()
    } else if (current.kind === 'cloze') {
      gradeCloze(typed, current.answer) ? markCorrect() : markWrong()
    }
  }

  return (
    <div className="duo-lesson-shell p-safe flex min-h-dvh w-full flex-col bg-[var(--duo-bg)]">
      <header className="duo-lesson-top flex items-center justify-between gap-3">
        <button type="button" onClick={() => { clearPlay(); nav('/study') }} className="rounded-lg p-1.5 text-zinc-400" aria-label="返回">
          <X size={18} />
        </button>
        <div className="min-w-0 text-center">
          <div className="truncate text-sm font-semibold">{title}</div>
          <div className="text-[11px] text-zinc-400">
            {A1_COURSE.title}
            {ref ? ` · ${ref.unit.title}` : ''}
          </div>
        </div>
        <span className="text-xs tabular-nums text-zinc-400">
          {index + 1}/{cards.length}
        </span>
      </header>

      <main className="duo-lesson-main flex flex-1 flex-col pt-4">
        <div className="card flex flex-1 flex-col p-5">
          {card?.kind === 'listen-error' && (
            <ListenErrorCard
              question={card.ref.question}
              lines={card.lines}
              status={status}
              playText={playText}
              onPick={(optId) => {
                if (status !== 'idle') return
                if (optId === card.ref.question.answerId) markCorrect()
                else markWrong()
              }}
            />
          )}
          {card?.kind === 'practice' && (() => {
            const current = card.item
            return (
            <>
          {current.kind === 'listen' && (
            <>
              <button type="button" className={`btn btn-gold min-h-12 w-full text-base ${normal.glow ? 'transport-playing' : ''}`} onClick={() => void playText(current.promptAudio)}>
                <Volume2 size={15} /> 听句子
              </button>
              <p className="mt-4 text-sm text-zinc-500">听句子，选出句中这个词的意思。</p>
              <p className="mt-1 text-[11px] text-zinc-400">选项是单词释义，不是整句翻译。</p>
              <div className={`mt-4 grid gap-2 ${status === 'wrong' ? 'course-answer-shake' : ''}`}>
                {current.options.map((zh) => {
                  let optCls = 'card w-full p-3 text-left text-sm'
                  if (status === 'correct' && zh === current.answerZh) optCls += ' course-answer-correct'
                  if (status === 'wrong' && zh === current.answerZh) optCls += ' course-answer-correct'
                  return (
                    <button key={zh} type="button" disabled={status !== 'idle'} className={optCls} onClick={() => (zh === current.answerZh ? markCorrect() : markWrong())}>
                      {zh}
                    </button>
                  )
                })}
              </div>
            </>
          )}
          {current.kind === 'read' && (
            <>
              <p className="text-2xl font-bold" lang="de">{current.promptText}</p>
              <div className={`mt-4 grid gap-2 ${status === 'wrong' ? 'course-answer-shake' : ''}`}>
                {current.options.map((zh) => {
                  let optCls = 'card w-full p-3 text-left text-sm'
                  if (status === 'correct' && zh === current.answerZh) optCls += ' course-answer-correct'
                  if (status === 'wrong' && zh === current.answerZh) optCls += ' course-answer-correct'
                  return (
                    <button key={zh} type="button" disabled={status !== 'idle'} className={optCls} onClick={() => (zh === current.answerZh ? markCorrect() : markWrong())}>
                      {zh}
                    </button>
                  )
                })}
              </div>
            </>
          )}

          {current.kind === 'article' && (
            <>
              <p className="text-2xl font-bold" lang="de">{current.bareWord}</p>
              <p className="mt-1 text-sm text-zinc-500">{current.zh}</p>
              <p className="mt-4 text-sm text-zinc-500">选出正确的冠词：</p>
              <div className={`mt-3 grid grid-cols-3 gap-2 ${status === 'wrong' ? 'course-answer-shake' : ''}`}>
                {current.options.map((art) => {
                  let optCls = 'card w-full p-3 text-center text-sm font-medium'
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
              <p>{current.promptZh}</p>
              <input className={`mt-4 w-full rounded-xl border border-zinc-200 bg-white px-3 py-3 text-lg dark:border-white/10 dark:bg-zinc-900 ${status === 'correct' ? 'course-answer-correct' : status === 'wrong' ? 'course-answer-wrong course-answer-shake' : ''}`} lang="de" autoCapitalize="off" value={typed} disabled={status !== 'idle'} onChange={(e) => setTyped(e.target.value)} placeholder="写下德语…" />
            </>
          )}
          {current.kind === 'cloze' && (
            <>
              <p className="text-lg" lang="de">{current.display}</p>
              <p className="mt-2 text-sm text-zinc-500">提示：{current.hint}</p>
              <input className={`mt-4 w-full rounded-xl border border-zinc-200 bg-white px-3 py-3 text-lg dark:border-white/10 dark:bg-zinc-900 ${status === 'correct' ? 'course-answer-correct' : status === 'wrong' ? 'course-answer-wrong course-answer-shake' : ''}`} lang="de" autoCapitalize="off" value={typed} disabled={status !== 'idle'} onChange={(e) => setTyped(e.target.value)} />
            </>
          )}
          {current.kind === 'speak' && (
            <>
              <p className="text-xl font-semibold" lang="de">{current.sentenceDe}</p>
              <p className="mt-2 text-sm text-zinc-500">{current.sentenceZh}</p>
              <p className="mt-3 text-sm text-zinc-500">先跟读一次，再进入下一题。跟读结果只供参考，不记对错。</p>
              <div className="mt-4 space-y-2">
                <button type="button" className="btn btn-gold min-h-12 w-full text-base" onClick={() => void playText(current.sentenceDe)}>
                  <Volume2 size={18} /> 常速播放示范
                </button>
                <ShadowRead
                  text={current.sentenceDe}
                  compact
                  sessionKey={`course-session:${mode}:${current.itemId}:${index}`}
                  onAttemptComplete={() => {
                    if (spokenOnce || status !== 'idle') return
                    setSpokenOnce(true)
                    setStatus('correct')
                    if (advanceTimer.current) window.clearTimeout(advanceTimer.current)
                    advanceTimer.current = window.setTimeout(() => advanceIdle(), courseCorrectDelayMs())
                  }}
                />
              </div>
              {spokenOnce && status === 'idle' && (
                <p className="mt-4 text-sm text-zinc-500">跟读完成，即将进入下一题…</p>
              )}
            </>
          )}
          {current.kind === 'tiles' && (
            <>
              <p className="mb-3 flex items-center gap-2 text-sm text-zinc-500">
                <ListOrdered size={14} /> 组句
              </p>
              <div className={`min-h-12 rounded-xl border border-dashed border-zinc-200 p-3 dark:border-white/10 ${status === 'correct' ? 'course-answer-correct' : status === 'wrong' ? 'course-answer-wrong course-answer-shake' : ''}`}>
                <div className="flex flex-wrap gap-2">
                  {placed.map((ti, pi) => (
                    <button key={`p-${pi}`} type="button" className="card px-3 py-2 text-sm" disabled={status !== 'idle'} onClick={() => setPlaced((prev) => prev.filter((_, j) => j !== pi))}>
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

            </>
            )
          })()}
          {status === 'wrong' && (
            <div className="course-feedback-slot mt-auto pt-6">
              <p className="font-medium text-red-500 dark:text-red-300">
                {card?.kind === 'practice' && card.item.kind === 'article'
                  ? articleWrongHint(card.item.answerArticle, card.item.bareWord, chosen)
                  : card?.kind === 'practice' && (card.item.kind === 'write' || card.item.kind === 'cloze')
                    ? writeWrongHint(correctLabel(), typed)
                    : card?.kind === 'practice' && card.item.kind === 'tiles'
                      ? tilesWrongHint(correctLabel())
                      : mcWrongHint(correctLabel(), chosen)}
              </p>
              <p className="mt-1 text-sm text-zinc-500">{WRONG_ERROR_BOOK}</p>
            </div>
          )}
        </div>
      </main>

      <div className="duo-lesson-footer">
        {showSubmit && (
          <button type="button" className="btn btn-gold w-full" onClick={submitTyped}>
            提交
          </button>
        )}
        {showContinue && (
          <button type="button" className="btn btn-gold w-full" onClick={advanceIdle}>
            继续
          </button>
        )}
      </div>
    </div>
  )
}

function ListenErrorCard({
  question,
  lines,
  status,
  playText,
  onPick,
}: {
  question: ListenQuestion
  lines: ListenLine[]
  status: 'idle' | 'correct' | 'wrong'
  playText: (text: string, pass?: 'normal' | 'slow' | 'fast') => Promise<void>
  onPick: (optId: string) => void
}) {
  const playAll = async () => {
    for (const line of lines) {
      await playText(line.de)
    }
  }
  return (
    <>
      <p className="text-sm text-zinc-500">听力错题 · 再听一遍相关音频后作答</p>
      <button type="button" className="btn btn-gold mt-3 min-h-12 w-full" onClick={() => void playAll()}>
        <Volume2 size={15} /> 播放全部
      </button>
      <ul className="mt-3 max-h-40 space-y-1 overflow-y-auto text-sm">
        {lines.map((l) => (
          <li key={l.id} className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-duo">{l.speaker || '旁白'}</span>
            <button type="button" className="btn btn-ghost h-8 px-2" onClick={() => void playText(l.de)}>
              <Volume2 size={12} /> 常速
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-base font-medium leading-relaxed">{question.promptZh}</p>
      <div className={`mt-4 grid gap-2 ${status === 'wrong' ? 'course-answer-shake' : ''}`}>
        {question.options.map((opt) => {
          let cls = 'card w-full p-3 text-left text-sm'
          if (status === 'correct' && opt.id === question.answerId) cls += ' course-answer-correct'
          if (status === 'wrong' && opt.id === question.answerId) cls += ' course-answer-correct'
          return (
            <button
              key={opt.id}
              type="button"
              disabled={status !== 'idle'}
              className={cls}
              onClick={() => onPick(opt.id)}
            >
              <span className="mr-2 text-xs text-zinc-400">{opt.id.toUpperCase()}.</span>
              {opt.text}
            </button>
          )
        })}
      </div>
    </>
  )
}

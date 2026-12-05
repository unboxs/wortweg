import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BookOpen, ListOrdered, Volume2, X } from 'lucide-react'
import { A1_COURSE, findItemRef } from '../data/courses/a1-path'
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
import { unlockMobileSpeech } from '../lib/tts'

type Mode = 'review' | 'errors'

export default function CourseSession({ mode }: { mode: Mode }) {
  const nav = useNavigate()
  const progress = loadCourseProgress()
  const lists = useStore((s) => s.lists)
  const mastered = useMemo(
    () => lists.flatMap((l) => l.entries).filter((e) => e.mastered),
    [lists],
  )

  const itemIds = useMemo(() => {
    if (mode === 'errors') return unresolvedErrors(progress).map((e) => e.itemId)
    const due = dueItems(progress)
    if (due.length > 0) return due
    return recentReviewItems(progress, 12)
  }, [mode])

  const items = useMemo(() => {
    const courseItems = buildItemsPractice(itemIds)
    if (mode === 'errors') return courseItems
    // 温习已掌握的词：并入复习池（最多 6 个），用读选中文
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
    return shuffle([...courseItems, ...extra])
  }, [itemIds, mastered, mode])
  const [index, setIndex] = useState(0)
  const [typed, setTyped] = useState('')
  const [placed, setPlaced] = useState<number[]>([])
  const [status, setStatus] = useState<'idle' | 'correct' | 'wrong'>('idle')
  const [spokenOnce, setSpokenOnce] = useState(false)
  const { speak, stop, speechUi } = useSpeech()
  const recordStudy = useStore((s) => s.recordStudy)
  const playToken = useRef(0)
  const [activePass, setActivePass] = useState<'normal' | null>(null)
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
    setSpokenOnce(false)
    clearPlay()
    return () => {
      if (advanceTimer.current) window.clearTimeout(advanceTimer.current)
    }
  }, [index])

  const playText = async (text: string) => {
    unlockMobileSpeech()
    const token = ++playToken.current
    setActivePass('normal')
    try {
      await speak(text)
    } finally {
      if (playToken.current === token) setActivePass(null)
    }
  }

  const title = mode === 'errors' ? '错题本' : '复习'
  const emptyLine =
    mode === 'errors' ? '暂时没有未解决的错题。' : '现在没有需要复习的词，继续往下学吧。'

  if (items.length === 0) {
    return (
      <div className="p-safe mx-auto flex min-h-dvh w-full max-w-lg flex-col bg-zinc-50 dark:bg-[#0c0c0e]">
        <header className="flex items-center justify-between gap-3 px-4 pt-3">
          <button type="button" onClick={() => nav('/study')} className="rounded-lg p-1.5 text-zinc-400" aria-label="返回">
            <X size={18} />
          </button>
          <div className="text-sm font-semibold">{title}</div>
          <span className="w-8" />
        </header>
        <main className="flex flex-1 flex-col items-center justify-center px-4 text-center">
          <BookOpen className="text-amber-500" size={28} />
          <p className="mt-4 text-sm text-zinc-600 dark:text-zinc-300">{emptyLine}</p>
          <Link to="/study" className="btn btn-gold mt-6">
            返回学习模式
          </Link>
        </main>
      </div>
    )
  }

  const current = items[index]
  const normal = capsuleChrome(
    activePass === 'normal' ? speechUi : { mode: 'idle', phase: 'none' },
    'normal',
    '常速'
  )

  const applyResult = (ok: boolean) => {
    const id = current.itemId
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
    advanceTimer.current = window.setTimeout(() => advance(), 800)
  }
  const markWrong = () => {
    setStatus('wrong')
    applyResult(false)
  }

  const advance = () => {
    if (advanceTimer.current) {
      window.clearTimeout(advanceTimer.current)
      advanceTimer.current = null
    }
    clearPlay()
    if (index + 1 >= items.length) nav('/study')
    else setIndex((i) => i + 1)
  }

  const correctLabel = () => {
    if (current.kind === 'listen' || current.kind === 'read') return current.answerZh
    if (current.kind === 'write' || current.kind === 'cloze') return current.answer
    if (current.kind === 'tiles') return current.answer.join(' ')
    return current.sentenceDe
  }

  const ref = findItemRef(current.itemId)

  return (
    <div className="p-safe mx-auto flex min-h-dvh w-full max-w-lg flex-col bg-zinc-50 dark:bg-[#0c0c0e]">
      <header className="flex items-center justify-between gap-3 px-4 pt-3">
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
          {index + 1}/{items.length}
        </span>
      </header>

      <main className="flex flex-1 flex-col px-4 pb-8 pt-4">
        <div className="card flex flex-1 flex-col p-5">
          {current.kind === 'listen' && (
            <>
              <button type="button" className={`btn btn-gold h-10 self-start ${normal.glow ? 'transport-playing' : ''}`} onClick={() => void playText(current.promptAudio)}>
                <Volume2 size={15} /> 听句子
              </button>
              <p className="mt-4 text-sm text-zinc-500">听句子，选出句中这个词的意思。</p>
              <p className="mt-1 text-[11px] text-zinc-400">选项是单词释义，不是整句翻译。</p>
              <div className="mt-4 grid gap-2">
                {current.options.map((zh) => (
                  <button key={zh} type="button" disabled={status !== 'idle'} className="card w-full p-3 text-left text-sm" onClick={() => (zh === current.answerZh ? markCorrect() : markWrong())}>
                    {zh}
                  </button>
                ))}
              </div>
            </>
          )}
          {current.kind === 'read' && (
            <>
              <p className="text-2xl font-bold" lang="de">{current.promptText}</p>
              <div className="mt-4 grid gap-2">
                {current.options.map((zh) => (
                  <button key={zh} type="button" disabled={status !== 'idle'} className="card w-full p-3 text-left text-sm" onClick={() => (zh === current.answerZh ? markCorrect() : markWrong())}>
                    {zh}
                  </button>
                ))}
              </div>
            </>
          )}
          {current.kind === 'write' && (
            <>
              <p>{current.promptZh}</p>
              <input className="mt-4 w-full rounded-xl border border-zinc-200 bg-white px-3 py-3 text-lg dark:border-white/10 dark:bg-zinc-900" lang="de" autoCapitalize="off" value={typed} disabled={status !== 'idle'} onChange={(e) => setTyped(e.target.value)} placeholder="写下德语…" />
              {status === 'idle' && (
                <button type="button" className="btn btn-gold mt-3 self-start" onClick={() => (transcribed(typed, current.answer) ? markCorrect() : markWrong())}>
                  提交
                </button>
              )}
            </>
          )}
          {current.kind === 'cloze' && (
            <>
              <p className="text-lg" lang="de">{current.display}</p>
              <p className="mt-2 text-sm text-zinc-500">提示：{current.hint}</p>
              <input className="mt-4 w-full rounded-xl border border-zinc-200 bg-white px-3 py-3 text-lg dark:border-white/10 dark:bg-zinc-900" lang="de" autoCapitalize="off" value={typed} disabled={status !== 'idle'} onChange={(e) => setTyped(e.target.value)} />
              {status === 'idle' && (
                <button type="button" className="btn btn-gold mt-3 self-start" onClick={() => (gradeCloze(typed, current.answer) ? markCorrect() : markWrong())}>
                  提交
                </button>
              )}
            </>
          )}
          {current.kind === 'speak' && (
            <>
              <p className="text-xl font-semibold" lang="de">{current.sentenceDe}</p>
              <p className="mt-2 text-sm text-zinc-500">{current.sentenceZh}</p>
              <p className="mt-3 text-sm text-zinc-500">先跟读一次，再进入下一题。跟读结果只供参考，不记对错。</p>
              <div className="mt-4 flex gap-2">
                <button type="button" className="btn btn-gold h-10" onClick={() => void playText(current.sentenceDe)}>
                  <Volume2 size={15} /> 常速
                </button>
                <ShadowRead
                  text={current.sentenceDe}
                  compact
                  sessionKey={`course-session:${mode}:${current.itemId}:${index}`}
                  onAttemptComplete={() => setSpokenOnce(true)}
                />
              </div>
              {spokenOnce && status === 'idle' && (
                <button
                  type="button"
                  className="btn btn-gold mt-6 self-start"
                  onClick={() => {
                    setStatus('correct')
                    advanceTimer.current = window.setTimeout(() => advance(), 400)
                  }}
                >
                  下一题
                </button>
              )}
            </>
          )}
          {current.kind === 'tiles' && (
            <>
              <p className="mb-3 flex items-center gap-2 text-sm text-zinc-500">
                <ListOrdered size={14} /> 组句
              </p>
              <div className="min-h-12 rounded-xl border border-dashed border-zinc-200 p-3 dark:border-white/10">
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

          {status === 'correct' && (
            <div className="mt-auto pt-6">
              <p className="font-medium text-emerald-600 dark:text-emerald-400">对了</p>
              <button type="button" className="btn btn-gold mt-3" onClick={advance}>
                下一题
              </button>
            </div>
          )}
          {status === 'wrong' && (
            <div className="mt-auto pt-6">
              <p className="font-medium text-red-500">不对，正确答案是 {correctLabel()}</p>
              <p className="mt-1 text-sm text-zinc-500">已记入错题本，稍后会再练</p>
              <button type="button" className="btn btn-gold mt-3" onClick={advance}>
                下一题
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}

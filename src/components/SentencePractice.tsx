import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Check, ListOrdered, TextCursorInput, Turtle, Volume2, X } from 'lucide-react'
import { usePracticePool, type PracticeSource } from '../hooks/usePracticePool'
import PracticeSourcePicker from './PracticeSourcePicker'
import {
  buildCloze,
  buildSentenceTiles,
  entriesWithSentences,
  firstUsableSentence,
  gradeCloze,
  gradeTileOrder,
  type PracticeSentence,
} from '../lib/practice-games'
import { shuffle as shuffleArr } from '../lib/exercises'
import { useSpeech } from '../hooks/useSpeech'
import { useStore } from '../store'
import { useVisualViewportLock } from '../hooks/useVisualViewportLock'
import { unlockMobileSpeech } from '../lib/tts'

type ClozeItem = {
  mode: 'cloze'
  sentence: PracticeSentence
  hint?: string
  display: string
  answer: string
}

type ListenItem = {
  mode: 'listen'
  sentence: PracticeSentence
  hint?: string
  tiles: string[]
  answer: string[]
}

type Item = ClozeItem | ListenItem

export default function SentencePractice({
  onExit,
  kind,
}: {
  onExit: () => void
  kind: 'cloze' | 'listen'
}) {
  const [source, setSource] = useState<PracticeSource | null>(null)
  const [picking, setPicking] = useState(true)
  const [queue, setQueue] = useState<Item[]>([])
  const [index, setIndex] = useState(0)
  const [done, setDone] = useState(false)
  const [typed, setTyped] = useState('')
  const [placedIdx, setPlacedIdx] = useState<number[]>([])
  const [feedback, setFeedback] = useState('')
  const [revealed, setRevealed] = useState(false)
  const [wrong, setWrong] = useState(false)

  const pool = usePracticePool(source)
  const { speak, speakExample, stop } = useSpeech()
  const recordStudy = useStore((s) => s.recordStudy)
  const slowRate = useStore((s) => s.settings.slowRate)

  const shellRef = useRef<HTMLDivElement | null>(null)
  const itemActive = !picking && !done && queue.length > 0 && index < queue.length
  useVisualViewportLock(shellRef, kind === 'cloze' && itemActive)

  const usable = useMemo(() => {
    const result: Item[] = []
    for (const entry of entriesWithSentences(pool.entries)) {
      const sentence = firstUsableSentence(entry)
      if (!sentence) continue
      const hint = sentence.zh || entry.zh
      if (kind === 'cloze') {
        const cloze = buildCloze(sentence.de, entry.german)
        if (!cloze) continue
        result.push({ mode: 'cloze', sentence, hint, display: cloze.display, answer: cloze.answer })
      } else {
        const tiles = buildSentenceTiles(sentence.de)
        if (!tiles) continue
        result.push({ mode: 'listen', sentence, hint, tiles: tiles.tiles, answer: tiles.answer })
      }
    }
    return result
  }, [pool.entries, kind])

  const startSession = useCallback((items: Item[]) => {
    setQueue(shuffleArr(items))
    setIndex(0)
    setDone(items.length === 0)
    setTyped('')
    setPlacedIdx([])
    setFeedback('')
    setRevealed(false)
    setWrong(false)
  }, [])

  useEffect(() => {
    if (picking || pool.loading) return
    startSession(usable)
  }, [picking, pool.loading, usable, startSession])

  const current = itemActive ? queue[index] : null

  const playSentence = useCallback(
    async (sentence: PracticeSentence, slow = false) => {
      if (sentence.sourceDeckId && sentence.audioName) {
        await speakExample(sentence.sourceDeckId, sentence.audioName)
        return
      }
      await speak(sentence.de, slow ? slowRate : undefined)
    },
    [speak, speakExample, slowRate],
  )

  const playedKey = useRef<string | null>(null)
  useEffect(() => {
    if (kind !== 'listen' || !current || revealed) return
    const key = `${index}:${current.sentence.de}`
    if (playedKey.current === key) return
    playedKey.current = key
    void playSentence(current.sentence)
  }, [kind, current, index, revealed, playSentence])

  const goNext = useCallback(() => {
    setTyped('')
    setPlacedIdx([])
    setFeedback('')
    setRevealed(false)
    setWrong(false)
    setIndex((i) => {
      if (i + 1 >= queue.length) {
        setDone(true)
        return i
      }
      return i + 1
    })
  }, [queue.length])

  const succeed = useCallback(() => {
    if (revealed) return
    setRevealed(true)
    setFeedback('')
    recordStudy(1)
    window.setTimeout(goNext, 750)
  }, [revealed, recordStudy, goNext])

  const fail = (message: string) => {
    setWrong(true)
    setFeedback(message)
  }

  const submitCloze = () => {
    if (!current || current.mode !== 'cloze' || revealed) return
    if (gradeCloze(typed, current.answer)) succeed()
    else fail('不对，再试一次。')
  }

  const tapTile = (tileIndex: number) => {
    if (!current || current.mode !== 'listen' || revealed) return
    if (placedIdx.includes(tileIndex)) return
    const next = [...placedIdx, tileIndex]
    setPlacedIdx(next)
    setWrong(false)
    setFeedback('')
    if (next.length !== current.answer.length) return
    const built = next.map((i) => current.tiles[i])
    if (gradeTileOrder(built, current.answer)) succeed()
    else {
      fail('不对，再排一次。')
      setPlacedIdx([])
    }
  }

  const unplace = (tileIndex: number) => {
    if (revealed) return
    setPlacedIdx((prev) => prev.filter((i) => i !== tileIndex))
    setWrong(false)
    setFeedback('')
  }

  const chooseSource = (next: PracticeSource) => {
    unlockMobileSpeech()
    setSource(next)
    setPicking(false)
  }

  const changeSource = () => {
    stop()
    setPicking(true)
    setQueue([])
    setIndex(0)
    setDone(false)
    playedKey.current = null
  }

  const handleExit = () => {
    stop()
    onExit()
  }

  const title = kind === 'cloze' ? '补缺' : '组句'
  const TitleIcon = kind === 'cloze' ? TextCursorInput : ListOrdered
  const blurb =
    kind === 'cloze'
      ? '看例句，把空出来的词填上。没有例句的词会跳过。'
      : '听例句，按顺序点回散落的单词，补成一句。'

  const header = (right?: ReactNode) => (
    <div className="flex items-center justify-between">
      <button
        type="button"
        onClick={handleExit}
        className="cursor-pointer rounded-lg p-1.5 text-zinc-400 transition hover:text-zinc-700 dark:hover:text-zinc-200"
        aria-label="退出"
      >
        <X size={18} />
      </button>
      <div className="flex items-center gap-2 text-sm font-semibold text-zinc-500 dark:text-zinc-400">
        <TitleIcon size={16} className="text-amber-500 dark:text-amber-300" />
        {title}
        {itemActive && (
          <span className="font-medium tabular-nums text-zinc-400">
            {index + 1}/{queue.length}
          </span>
        )}
      </div>
      {right ?? <span className="w-8" />}
    </div>
  )

  const changeLink = (
    <button
      type="button"
      onClick={changeSource}
      className="cursor-pointer text-[11px] text-zinc-400 transition hover:text-zinc-700 dark:hover:text-zinc-200"
    >
      换词源
    </button>
  )

  const replayRow = current && (
    <div className="mt-4 flex items-center justify-center gap-3">
      <button
        type="button"
        onClick={() => void playSentence(current.sentence)}
        className="btn btn-ghost h-11 w-11 rounded-full px-0"
        aria-label="重听例句"
      >
        <Volume2 size={18} />
      </button>
      {!(current.sentence.sourceDeckId && current.sentence.audioName) && (
        <button
          type="button"
          onClick={() => void playSentence(current.sentence, true)}
          className="btn btn-ghost h-11 w-11 rounded-full px-0"
          aria-label="慢速重听"
        >
          <Turtle size={17} />
        </button>
      )}
    </div>
  )

  const feedbackLine = feedback ? (
    <p role="alert" className="mt-4 text-center text-base font-medium text-red-600 dark:text-red-300">
      {feedback}
    </p>
  ) : null

  if (picking) {
    return (
      <div className="drill-shell mx-auto flex min-h-dvh w-full max-w-lg flex-col">
        {header()}
        <p className="mt-3 text-center text-xs text-zinc-400 dark:text-zinc-500">{blurb}</p>
        <div className="mt-6 flex-1">
          <PracticeSourcePicker value={source} onChange={chooseSource} mode="sentence" />
        </div>
      </div>
    )
  }

  if (pool.loading) {
    return (
      <div className="drill-shell mx-auto flex min-h-dvh w-full max-w-lg flex-col">
        {header(changeLink)}
        <div className="flex flex-1 items-center justify-center">
          <p className="text-sm text-zinc-400 dark:text-zinc-500">正在载入…</p>
        </div>
      </div>
    )
  }

  if (done || queue.length === 0) {
    const empty = queue.length === 0
    return (
      <div className="drill-shell mx-auto flex min-h-dvh w-full max-w-lg flex-col">
        {header(changeLink)}
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <p className="text-lg font-semibold text-zinc-700 dark:text-zinc-200">
            {empty ? '这份词源里没有可用的例句，换一个词源试试。' : '这一组练完了'}
          </p>
          {empty && pool.emptyHint && (
            <p className="text-sm text-zinc-400 dark:text-zinc-500">{pool.emptyHint}</p>
          )}
          <div className="flex flex-wrap justify-center gap-3">
            {empty ? (
              <button type="button" className="btn btn-gold" onClick={changeSource}>
                换词源
              </button>
            ) : (
              <button type="button" className="btn btn-gold" onClick={() => startSession(usable)}>
                再来一组
              </button>
            )}
            <button type="button" className="btn btn-ghost" onClick={handleExit}>
              结束
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (!current) {
    return (
      <div className="drill-shell mx-auto flex min-h-dvh w-full max-w-lg flex-col">
        {header(changeLink)}
      </div>
    )
  }


  return (
    <div
      ref={kind === 'cloze' ? shellRef : undefined}
      className={
        kind === 'cloze'
          ? 'practice-shell safe-top bg-zinc-50 dark:bg-[#0c0c0e]'
          : 'drill-shell mx-auto flex min-h-dvh w-full max-w-lg flex-col'
      }
    >
      <div className={kind === 'cloze' ? 'mx-auto flex min-h-0 w-full max-w-lg flex-1 flex-col px-4 pt-4' : ''}>
        {header(changeLink)}
        <p className="mt-2 text-center text-xs text-zinc-400 dark:text-zinc-500">{pool.label}</p>

        {current.mode === 'cloze' && (
          <div className="flex flex-1 flex-col items-center pt-6 text-center">
            {current.hint && <p className="text-sm text-zinc-500 dark:text-zinc-400">{current.hint}</p>}
            <h2 className="mt-3 px-2 font-mono text-2xl font-semibold leading-relaxed sm:text-3xl">
              {revealed ? current.sentence.de : current.display}
            </h2>
            {replayRow}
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
            </div>
            {feedbackLine}
            {revealed && (
              <div className="mt-4 flex items-center justify-center gap-2 text-emerald-600 dark:text-emerald-400">
                <Check size={18} />
                <span className="font-medium">{current.answer}</span>
              </div>
            )}
          </div>
        )}

        {current.mode === 'listen' && (
          <div className="flex flex-1 flex-col items-center pt-6 text-center">
            {current.hint && !revealed && (
              <p className="text-sm text-zinc-500 dark:text-zinc-400">{current.hint}</p>
            )}
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
              {revealed ? current.sentence.de : '先听例句，再按正确顺序点词组句'}
            </p>
            {replayRow}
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
                  onClick={() => unplace(i)}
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
            {feedbackLine}
            {revealed && (
              <div className="mt-4 flex items-center justify-center gap-2 text-emerald-600 dark:text-emerald-400">
                <Check size={18} />
                <span className="font-medium">正确</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

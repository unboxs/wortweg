import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Check, Keyboard, Turtle, Volume2, X } from 'lucide-react'
import { useStore } from '../store'
import { useSpeech } from '../hooks/useSpeech'
import { stopSpeaking, unlockMobileSpeech } from '../lib/tts'
import { playLetterSequence, primeLetterAudio, stopLetterAudio } from '../lib/letter-audio'
import { useVisualViewportLock } from '../hooks/useVisualViewportLock'
import {
  pickSpellQuestion,
  spellable,
  spellMatch,
  spellSpaceReplaysWhileTyping,
  type SpellLengthFilter,
  type SpellQ,
} from '../lib/spell-dictation'
import { capsuleChrome } from '../lib/teach-playback-ui'
import type { AudioUiState } from '../lib/teach-playback-ui'

/**
 * 字母听写：逐字母读德语字母名，写下单词。
 * 全屏 overlay 盖住底栏；首题在进入手势里开播；空格在输入框内也可重播。
 */

export default function SpellDictation({
  onExit,
  initial,
  alreadyPlaying = false,
  externalPool,
  maxItems,
  onCourseComplete,
}: {
  onExit: () => void
  initial?: SpellQ | null
  alreadyPlaying?: boolean
  /** 课程字母听写：只用课程已完成词课里的可拼写词 */
  externalPool?: SpellQ[]
  maxItems?: number
  onCourseComplete?: () => void
}) {
  const lists = useStore((s) => s.lists)
  const rate = useStore((s) => s.settings.rate)
  const voiceURI = useStore((s) => s.settings.voiceURI)
  const { speak } = useSpeech()
  const shellRef = useRef<HTMLDivElement>(null)
  useVisualViewportLock(shellRef, true)

  const [length, setLength] = useState<SpellLengthFilter>('all')
  const masteredPool = useMemo(
    () =>
      externalPool ??
      lists
        .flatMap((l) => l.entries)
        .filter((e) => e.mastered)
        .map(spellable)
        .filter((q): q is SpellQ => q !== null),
    [lists, externalPool],
  )

  const [q, setQ] = useState<SpellQ>(() => initial ?? pickSpellQuestion(masteredPool, 'all'))
  const [text, setText] = useState('')
  const [result, setResult] = useState<boolean | null>(null)
  const [speakingIdx, setSpeakingIdx] = useState(-1)
  const [audioUi, setAudioUi] = useState<AudioUiState>(() =>
    alreadyPlaying ? { mode: 'playing', phase: 'normal' } : { mode: 'idle', phase: 'none' },
  )
  const [revealed, setRevealed] = useState(false)
  const [score, setScore] = useState({ ok: 0, total: 0 })
  const playGen = useRef(0)
  const finishedRef = useRef(false)

  const play = (word: string, slow = false) => {
    unlockMobileSpeech()
    primeLetterAudio()
    const gen = ++playGen.current
    stopSpeaking()
    stopLetterAudio()
    setSpeakingIdx(-1)
    setAudioUi({ mode: 'loading', phase: slow ? 'slow' : 'normal' })
    void playLetterSequence(word, {
      gapMs: slow ? 950 : 450,
      isCurrent: () => playGen.current === gen,
      onIndex: (i) => {
        if (playGen.current !== gen) return
        setAudioUi({ mode: 'playing', phase: slow ? 'slow' : 'normal' })
        setSpeakingIdx(i)
      },
    }).then(() => {
      if (playGen.current !== gen) return
      setSpeakingIdx(-1)
      setAudioUi({ mode: 'idle', phase: 'none' })
    })
  }

  const nextQ = (opts?: { autoPlay?: boolean }) => {
    if (maxItems && score.total >= maxItems) {
      if (onCourseComplete && !finishedRef.current) {
        finishedRef.current = true
        onCourseComplete()
      }
      return
    }
    const nq = pickSpellQuestion(masteredPool, length)
    setQ(nq)
    setText('')
    setResult(null)
    setRevealed(false)
    if (opts?.autoPlay !== false) play(nq.word)
  }

  useEffect(() => () => {
    playGen.current++
    stopSpeaking()
    stopLetterAudio()
  }, [])

  // COM-36: 首题进入即自动逐字母朗读（课程入口的进入手势里已 primeLetterAudio）。
  // StrictMode 开发态会先卸载再挂载：卸载清理会停掉第一次播放，重挂载后再播一次即可，
  // 不会在生产环境造成可闻的双播。
  useEffect(() => {
    if (alreadyPlaying) return
    play(q.word)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 答对短延迟自动下一题；答错不自动跳，等「下一题」
  useEffect(() => {
    if (result !== true) return
    const t = setTimeout(() => nextQ(), 1100)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== ' ') return
      if (!spellSpaceReplaysWhileTyping((e.target as HTMLElement | null)?.tagName)) return
      if (result !== null) return
      e.preventDefault()
      play(q.word)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, result, rate, voiceURI])

  const submit = () => {
    if (result !== null || !text.trim()) return
    const ok = spellMatch(text, q.word)
    setResult(ok)
    if (ok) useStore.getState().recordStudy(1)
    setScore((s) => ({ ok: s.ok + (ok ? 1 : 0), total: s.total + 1 }))
  }

  const normal = capsuleChrome(audioUi, 'normal', '重播字母拼写')
  const slow = capsuleChrome(audioUi, 'slow', '慢速重播')

  if (onCourseComplete && masteredPool.length === 0) {
    return (
      <div ref={shellRef} className="drill-overlay">
        <div className="mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col items-center justify-center gap-4 text-center">
          <p className="text-sm text-zinc-500 dark:text-zinc-400">学过的词里还没有适合字母听写的，先完成前面的词课吧。</p>
          <button type="button" className="btn btn-gold" onClick={onCourseComplete}>
            完成本课
          </button>
          <button type="button" className="btn btn-ghost" onClick={onExit}>
            返回
          </button>
        </div>
      </div>
    )
  }

  return (
    <div ref={shellRef} className="drill-overlay">
      <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              playGen.current++
              stopSpeaking()
              stopLetterAudio()
              onExit()
            }}
            className="cursor-pointer rounded-lg p-1.5 text-zinc-400 transition hover:text-zinc-700 dark:hover:text-zinc-200"
            aria-label="退出"
          >
            <X size={18} />
          </button>
          <div className="flex items-center gap-2 text-sm font-semibold text-zinc-500 dark:text-zinc-400">
            <Keyboard size={16} className="text-duo" />
            字母听写 · {score.ok}/{score.total}
          </div>
          <span className="text-[10px] text-zinc-400 dark:text-zinc-600">
            {masteredPool.length >= 3 ? '已掌握' : '词库'}
          </span>
        </div>

        <div className="mt-3 flex flex-wrap justify-center gap-1.5">
          {([
            ['all', '全部'],
            ['short', '短'],
            ['mid', '中'],
            ['long', '长'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setLength(id)}
              className={`chip border ${
                length === id
                  ? 'border-[#58cc02]/60 bg-duo-soft text-duo'
                  : 'border-zinc-200 text-zinc-500 dark:border-white/10 dark:text-zinc-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <p className="mt-3 text-center text-xs text-zinc-400 dark:text-zinc-500">
          <span className="drill-mobile-hint">听字母拼写，写下这个词</span>
          <span className="drill-desktop-hint">听字母拼写（be, ce, eff…）· Enter 提交 · 空格 重播</span>
        </p>

        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {[...q.word].map((_, i) => (
            <motion.span
              key={i}
              animate={{ scale: speakingIdx === i ? 1.25 : 1 }}
              transition={{ type: 'spring', stiffness: 400, damping: 25 }}
              className={`flex h-9 w-9 items-center justify-center rounded-xl border text-lg font-bold ${
                speakingIdx === i
                  ? 'border-[#58cc02]/70 bg-duo-soft text-duo'
                  : 'border-zinc-200 text-zinc-400 dark:border-white/10 dark:text-zinc-600'
              }`}
            >
              {result !== null ? q.word[i] : '·'}
            </motion.span>
          ))}
        </div>

        <div className="mt-6 flex items-center justify-center gap-3">
          <button
            type="button"
            onPointerDown={() => {
              unlockMobileSpeech()
              primeLetterAudio()
            }}
            onClick={() => play(q.word)}
            className={`btn btn-gold relative h-14 w-14 rounded-full px-0 ${normal.glow ? 'transport-playing' : ''}`}
            aria-label={normal.ariaLabel}
            title={normal.ariaLabel}
          >
            <Volume2 size={22} />
            {normal.badge && <span className="teach-audio-badge" aria-hidden />}
          </button>
          <button
            type="button"
            onPointerDown={() => {
              unlockMobileSpeech()
              primeLetterAudio()
            }}
            onClick={() => play(q.word, true)}
            className={`btn btn-ghost relative h-12 w-12 rounded-full px-0 ${slow.glow ? 'transport-playing' : ''}`}
            aria-label={slow.ariaLabel}
            title={slow.ariaLabel}
          >
            <Turtle size={18} />
            {slow.badge && <span className="teach-audio-badge" aria-hidden />}
          </button>
        </div>

        <div className="mx-auto mt-6 w-full max-w-xs">
          <input
            autoFocus
            lang="de"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="done"
            className="input text-center font-mono text-lg"
            style={{ fontSize: '16px' }}
            placeholder={result !== null ? (result ? '下一题…' : '看答案后点下一题') : '写下听到的词…'}
            value={text}
            disabled={result !== null}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit()
              if (e.key === ' ') {
                e.preventDefault()
                if (result === null) play(q.word)
              }
            }}
          />
        </div>

        {result === null ? (
          revealed ? (
            <div className="mt-3 text-center font-mono text-sm text-duo">
              提示：{q.word[0]}…（{q.word.length} 个字母）
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setRevealed(true)}
              className="mx-auto mt-3 block cursor-pointer text-[11px] text-zinc-400 underline decoration-dotted dark:text-zinc-500"
            >
              听不出来？看提示
            </button>
          )
        ) : (
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-4 text-center">
            <div
              className={`flex items-center justify-center gap-1.5 text-lg font-bold ${
                result ? 'text-emerald-500 dark:text-emerald-300' : 'text-red-500 dark:text-red-400'
              }`}
            >
              {result ? (
                <>
                  <Check size={20} /> 正确
                  {text.trim() !== q.word ? <span className="text-sm font-medium">（词典形：{q.word}）</span> : null}
                </>
              ) : (
                `✗ 正确拼写：${q.word}`
              )}
            </div>
            <div className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{q.zh}</div>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <button type="button" className="btn btn-ghost h-10" onClick={() => play(q.word)}>
                再听一次
              </button>
              <button type="button" className="btn btn-ghost h-10" onClick={() => speak(q.word)}>
                整词发音
              </button>
              <button type="button" className="btn btn-gold h-10" onClick={() => nextQ()}>
                {maxItems && score.total >= maxItems ? '完成本课' : '下一题'}
              </button>
            </div>
          </motion.div>
        )}
        <p className="mt-auto pt-4 text-center text-[10px] leading-relaxed text-zinc-400 dark:text-zinc-600">
          字母发音录音：Jeuwre，来自 Wikimedia Commons，采用 CC BY-SA 4.0 许可。
          来源：
          <a href="https://en.wiktionary.org/wiki/Appendix:German_alphabet" target="_blank" rel="noopener noreferrer" className="underline">Wiktionary 德语字母表</a>
          · 许可：
          <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer" className="underline">CC BY-SA 4.0</a>
          <br />
          音频仅做了格式转换（Ogg 转为 MP3），未改内容。
        </p>
      </div>
    </div>
  )
}

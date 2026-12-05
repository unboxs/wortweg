import { startTransition, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowRight, BookOpen, Gem, Headphones, Hash, Keyboard, Link2, ListOrdered, MapPin, PlusCircle, RefreshCw, Shuffle, SkipBack, TextCursorInput, Turtle, Volume2, X } from 'lucide-react'
import { useStore, type NewEntrySeed } from '../store'
import type { Entry } from '../types'
import { useSpeech } from '../hooks/useSpeech'
import { useVisualViewportLock } from '../hooks/useVisualViewportLock'
import { useImportedDecks } from '../hooks/useImportedDecks'
import { prefetchDeckAudio, primeDeckAudio } from '../lib/apkg/playback'
import { scheduleTeachIdleWork, shouldRenderTeachCardMedia } from '../lib/teach-gesture'
import { capsuleChrome } from '../lib/teach-playback-ui'
import { speakSequence, unlockMobileSpeech } from '../lib/tts'
import { pickSpellQuestion, spellable, toSpelling, type SpellQ } from '../lib/spell-dictation'
import { numberToGerman, type RangeId } from '../lib/numbers'
import { normalizeDe } from '../lib/goldlist'
import { buildExercise, shuffle, type ExEntry } from '../lib/exercises'
import { takeInDeckOrder } from '../lib/apkg/order'
import { listNotes } from '../lib/apkg/storage'
import { noteToSeed } from '../lib/apkg/seed'
import type { StoredNote } from '../lib/apkg/types'
import { BANK } from '../data/bank'
import { SCENES } from '../data/scenes'
import { A1_COURSE, A1_UNITS } from '../data/courses/a1-path'
import {
  completedCount,
  currentUnitId,
  homePrimaryCta,
  isUnitCompleted,
  isUnitUnlocked,
  loadCourseProgress,
  unresolvedErrors,
} from '../lib/course-progress'
import { DeckImage, ExampleList, GrammarLine } from '../components/ImportedBits'
import { IpaLine } from '../components/IpaLine'
import { Gloss } from '../components/Gloss'
import { TtsNotice } from '../components/TtsNotice'
import { ShadowRead } from '../components/ShadowRead'
import TeachCardSwiper from '../components/TeachCardSwiper'
import { isShadowDialogOpen } from '../lib/shadow-session'
import { decideTeachAutoplay } from '../lib/teach-autoplay'
import { Bar } from '../components/ui'
import NumberTrainer from '../components/NumberTrainer'
import MatchGame from '../components/MatchGame'
import ExerciseCard from '../components/ExerciseCard'
import SpellDictation from '../components/SpellDictation'
import SentencePractice from '../components/SentencePractice'
import BankCategoryGroups from '../components/BankCategoryGroups'

/**
 * 学习区（全屏沉浸）：冷却期里唯一该待的地方。
 * 温习已掌握词 / 探索词库 —— 七题型练习流（抄写、冠词、补字母、听写、
 * 例句填空、释义→德语、句子重组），解出自动翻页；连线、句子补齐（补缺 / 组句）、
 * 字母听写、数字训练为独立模式。
 * 刻意不含"冷却中的列表"——保护 Goldlist 的自然遗忘筛选。
 * 卡片切换用"只进不出"动画（mode="wait" 在失焦窗口会永久卡死）。
 * 教学会话用 10/80/10 外壳（teach-shell）：顶栏 10%（标题、退出、教学/练习），
 * 中间 80% 是牌桌（扑克牌 + Swiper cards 3D 翻卡），底栏 10% 是常速/慢速/跟读胶囊和几分之几进度条。
 * 外壳盖住应用底栏与桌面侧栏。安全区只算在各自区域内（顶在顶栏里、底在底栏里）。
 * 练习仍用 practice-shell / word-nav。
 */

type Mode = 'review' | 'explore' | 'match' | 'spell' | 'numbers' | 'cloze' | 'listen'

function entryToCard(entry: Entry): StudyCard {
  return {
    german: entry.german,
    zh: entry.zh,
    en: entry.en,
    example: entry.example,
    examples: entry.examples,
    note: entry.note,
    ipa: entry.ipa,
    fromImport: Boolean(entry.sourceDeckId),
    grammar: entry.grammar,
    level: entry.level,
    sourceDeckId: entry.sourceDeckId,
    audioName: entry.audioName,
    imageName: entry.imageName,
    sourceGuid: entry.sourceGuid,
    tags: entry.tags,
  }
}

interface StudyCard extends ExEntry {
  en?: string
  note?: string
  sourceGuid?: string
  tags?: string[]
}

const typingIn = (e: KeyboardEvent): boolean => {
  const t = e.target as HTMLElement | null
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')
}

export default function Study() {
  const nav = useNavigate()
  const lists = useStore((s) => s.lists)
  const settings = useStore((s) => s.settings)
  const setSettings = useStore((s) => s.setSettings)
  const createList = useStore((s) => s.createList)
  const recordStudy = useStore((s) => s.recordStudy)
  const { speak, speakEntry, speakEntryLesson, speakEntryWithExamples, stop, speechUi } = useSpeech()
  const { decks: importedDecks, ready: decksReady } = useImportedDecks()
  const practice = settings.studyMode === 'practice'
  // 开场/翻页的自动朗读必须发生在点击调用栈里，iOS 才允许出声。
  // 随后的 effect 再读一次就会叠成两声，用这个标记跳过那一次。
  const skipAutoRef = useRef(false)

  const [mode, setMode] = useState<Mode | null>(null)
  const [spellBoot, setSpellBoot] = useState<{ q: SpellQ; alreadyPlaying: boolean } | null>(null)
  const [numberBoot, setNumberBoot] = useState<{ n: number; rangeId: RangeId; alreadyPlaying: boolean } | null>(null)
  const [theme, setTheme] = useState<string | null>(null)
  const [pool, setPool] = useState<StudyCard[]>([])
  const [idx, setIdx] = useState(0)
  const [mediaIdx, setMediaIdx] = useState(0)
  const [finished, setFinished] = useState(false)
  // 已解出的下标集合；解出才能继续
  const [solved, setSolved] = useState<Set<number>>(() => new Set())
  const [noteBank, setNoteBank] = useState<Map<string, StoredNote[]>>(new Map())
  const [notesReady, setNotesReady] = useState(false)
  const studied = useRef(new Set<number>())
  const idxRef = useRef(0)
  idxRef.current = idx
  const lastAutoplayRef = useRef<number | null>(null)

  if (
    decksReady &&
    mode === 'explore' &&
    theme?.startsWith('import:') &&
    !importedDecks.some((deck) => deck.id === theme.slice('import:'.length))
  ) {
    setMode(null)
    setTheme(null)
    setPool([])
    setIdx(0)
    setMediaIdx(0)
    setFinished(false)
    setSolved(new Set())
  }

  useEffect(() => {
    if (!decksReady) return
    if (importedDecks.length === 0) {
      setNoteBank((prev) => (prev.size === 0 ? prev : new Map()))
      setNotesReady(true)
      return
    }
    let cancelled = false
    setNotesReady(false)
    void Promise.all(importedDecks.map(async (deck) => [deck.id, await listNotes(deck.id)] as const)).then((pairs) => {
      if (cancelled) return
      setNoteBank(new Map(pairs))
      setNotesReady(true)
    })
    return () => {
      cancelled = true
    }
  }, [importedDecks, decksReady])

  const mastered = useMemo(() => lists.flatMap((l) => l.entries).filter((e) => e.mastered), [lists])
  const used = useMemo(() => new Set(lists.flatMap((l) => l.entries.map((e) => normalizeDe(e.german)))), [lists])

  const speakFirstFromGesture = (cards: StudyCard[]) => {
    // 练习模式的题型要等渲染后才知道该不该读，避免在点击里泄题
    if (practice || !settings.autoSpeak || !cards[0]) return
    skipAutoRef.current = true
    lastAutoplayRef.current = 0
    setMediaIdx(0)
    void speakEntryLesson(cards[0])
    scheduleTeachIdleWork(() => {
      const warm = (item: StudyCard | undefined) => {
        if (item?.sourceDeckId && item.audioName) prefetchDeckAudio(item.sourceDeckId, item.audioName)
        for (const example of item?.examples ?? []) {
          if (item?.sourceDeckId && example.audioName) prefetchDeckAudio(item.sourceDeckId, example.audioName)
        }
      }
      warm(cards[0])
      warm(cards[1])
    })
  }

  const startReview = () => {
    const next = shuffle(mastered).slice(0, 25).map(entryToCard)
    setMode('review')
    setPool(next)
    setIdx(0)
    setMediaIdx(0)
    setFinished(false)
    setSolved(new Set())
    studied.current = new Set()
    speakFirstFromGesture(next)
  }

  const startExplore = (themeId: string) => {
    const cat = BANK.find((c) => c.id === themeId)
    if (!cat) return
    const fresh = cat.entries.filter((e) => !used.has(normalizeDe(e.german)))
    const next = shuffle(fresh).slice(0, 25).map((entry) => ({ german: entry.german, zh: entry.zh, example: entry.example, tags: [themeId] }))
    setMode('explore')
    setTheme(themeId)
    setPool(next)
    setIdx(0)
    setMediaIdx(0)
    setFinished(false)
    setSolved(new Set())
    studied.current = new Set()
    speakFirstFromGesture(next)
  }

  const startImported = (deckId: string, afterGuid?: string) => {
    const deck = importedDecks.find((item) => item.id === deckId)
    const notes = noteBank.get(deckId)
    if (!deck || !notes) return
    const fresh = notes.filter((note) => !used.has(normalizeDe(note.german)))
    const next = takeInDeckOrder(fresh, deck.guids, 25, afterGuid).map((note) => {
      const seed = noteToSeed(note, deck.name)
      return { ...seed, fromImport: true }
    })
    setMode('explore')
    setTheme(`import:${deckId}`)
    setPool(next)
    setIdx(0)
    setMediaIdx(0)
    setFinished(false)
    setSolved(new Set())
    studied.current = new Set()
    speakFirstFromGesture(next)
  }

  const card = pool[idx]
  const importedDeck = theme?.startsWith('import:') ? importedDecks.find((item) => item.id === theme.slice('import:'.length)) : null
  const catName = importedDeck?.name ?? (theme ? BANK.find((c) => c.id === theme)?.name : null)
  // 每个词条随机派生一种题型（父级持有，便于按题型决定是否自动朗读）
  const ex = useMemo(() => (card ? buildExercise(card) : null), [card, idx])

  const prefetchAround = (index: number) => {
    const warm = (item: StudyCard | undefined) => {
      if (item?.sourceDeckId && item.audioName) prefetchDeckAudio(item.sourceDeckId, item.audioName)
      for (const example of item?.examples ?? []) {
        if (item?.sourceDeckId && example.audioName) prefetchDeckAudio(item.sourceDeckId, example.audioName)
      }
    }
    warm(pool[index])
    warm(pool[index + 1])
    warm(pool[index - 1])
  }

  const queuePrefetch = (index: number) => {
    setMediaIdx(index)
    scheduleTeachIdleWork(() => prefetchAround(index))
  }

  // 自动朗读：教学模式总是读（这就是"听"的部分）；练习模式只读不泄题的题型
  useEffect(() => {
    if (!card || finished || !ex || mode === 'numbers' || mode === 'match' || mode === 'spell' || mode === 'cloze' || mode === 'listen') return
    if (skipAutoRef.current) {
      skipAutoRef.current = false
      return
    }
    if (settings.autoSpeak && (!practice || ex.speakOnEnter)) {
      if (!practice) void speakEntryLesson(card)
      else if (ex.kind === 'copy') void speakEntryWithExamples(card)
      else void speakEntry(card)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, card?.german, finished])

  const startTeachAutoplay = (visible: number) => {
    const decision = decideTeachAutoplay({
      autoSpeak: settings.autoSpeak,
      practice,
      finished: false,
      nextIndex: visible,
      poolLength: pool.length,
    })
    if (decision.speakIndex == null) {
      if (decision.stopPrevious) {
        stop()
        lastAutoplayRef.current = null
      }
      return
    }
    skipAutoRef.current = true
    lastAutoplayRef.current = decision.speakIndex
    const target = decision.speakIndex
    void speakEntryLesson(pool[target]).then((result) => {
      if (result === 'blocked' || result === 'error' || result === 'empty') {
        if (lastAutoplayRef.current === target) lastAutoplayRef.current = null
      }
    })
  }

  const goToTeachCard = (next: number) => {
    const current = idxRef.current
    if (next === current) return
    if (!practice && !studied.current.has(current)) {
      studied.current.add(current)
      recordStudy(1)
    }
    if (next < 0) return
    if (next >= pool.length) {
      skipAutoRef.current = true
      lastAutoplayRef.current = null
      stop()
      setFinished(true)
      return
    }
    if (!practice) {
      // 手指还在拖时只停掉上一张的声音并改下标；自动朗读和预取等到停稳。
      stop()
      lastAutoplayRef.current = null
      skipAutoRef.current = true
      idxRef.current = next
      startTransition(() => setIdx(next))
      return
    }
    startTeachAutoplay(next)
    idxRef.current = next
    setIdx(next)
  }

  /** 滑动停稳后：若可见卡还没开读（连续滑时通知被丢掉），补读这一张。 */
  const onTeachCardSettled = (visible: number) => {
    if (finished) return
    if (visible !== idxRef.current) {
      goToTeachCard(visible)
    }
    if (practice) return
    if (lastAutoplayRef.current !== visible) startTeachAutoplay(visible)
    queuePrefetch(visible)
  }

  const advance = (mark: boolean) => {
    if (!card) return
    if (!practice && !studied.current.has(idx)) {
      studied.current.add(idx)
      recordStudy(1)
    }
    if (practice) {
      if (mark) {
        setSolved((prev) => {
          const next = new Set(prev)
          next.add(idx)
          return next
        })
      } else if (!solved.has(idx)) return
    }
    // 教学模式：自由翻页，目标下标走 goToTeachCard（连翻时不会只 +1 落后）
    goToTeachCard(idxRef.current + 1)
  }

  // 键盘：→ 在练习模式需已解出，教学模式自由；← 回看；S/D 朗读。正在输入时忽略。
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!card || finished || mode === 'numbers' || mode === 'match' || mode === 'spell' || mode === 'cloze' || mode === 'listen') return
      if (typingIn(e) || isShadowDialogOpen()) return
      if (e.key === 'ArrowRight') advance(false)
      else if (e.key === 'ArrowLeft') {
        if (idxRef.current > 0) goToTeachCard(idxRef.current - 1)
      }       else if (e.key.toLowerCase() === 's') void speakEntry(card)
      else if (e.key.toLowerCase() === 'd') void speakEntry(card, settings.slowRate)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, card, finished, solved, settings.slowRate, practice])

  const practiceShellRef = useRef<HTMLDivElement>(null)
  const lockPractice = practice && (mode === 'review' || mode === 'explore') && !finished
  useVisualViewportLock(practiceShellRef, Boolean(lockPractice))

  const createFromExplore = () => {
    if (!theme || pool.length === 0) return
    const seeds: NewEntrySeed[] = pool.map((c) => ({
      german: c.german,
      zh: c.zh,
      en: c.en,
      example: c.example,
      examples: c.examples,
      note: c.note,
      ipa: c.ipa,
      grammar: c.grammar,
      level: c.level,
      audioName: c.audioName,
      imageName: c.imageName,
      sourceDeckId: c.sourceDeckId,
      sourceGuid: c.sourceGuid,
      tags: c.tags?.length ? c.tags : [theme],
    }))
    const cat = BANK.find((c) => c.id === theme)
    const listName = importedDeck ? `Headlist · ${importedDeck.name}` : cat ? `Headlist · ${cat.name}` : 'Headlist'
    const id = createList(listName, seeds, theme)
    nav(`/write/${id}`)
  }

  // ── 独立模式 ──
  if (mode === 'numbers')
    return (
      <NumberTrainer
        onExit={() => {
          setNumberBoot(null)
          setMode(null)
        }}
        initial={numberBoot}
      />
    )
  if (mode === 'match') return <MatchGame onExit={() => setMode(null)} />
  if (mode === 'spell')
    return (
      <SpellDictation
        onExit={() => {
          setSpellBoot(null)
          setMode(null)
        }}
        initial={spellBoot?.q}
        alreadyPlaying={Boolean(spellBoot?.alreadyPlaying)}
      />
    )
  if (mode === 'cloze') return <SentencePractice kind="cloze" onExit={() => setMode(null)} />
  if (mode === 'listen') return <SentencePractice kind="listen" onExit={() => setMode(null)} />

  // ── 模式选择 ──
  if (!mode)
    return (
      <div className="p-safe flex min-h-dvh items-center justify-center">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-lg space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-lg font-bold tracking-tight">
              <Headphones size={20} className="text-amber-500 dark:text-amber-300" />
              学习模式
            </div>
            <button onClick={() => nav('/')} className="btn btn-ghost h-9">
              <X size={15} /> 退出
            </button>
          </div>

          <CourseHomeCard />

          <button
            onClick={startReview}
            disabled={mastered.length === 0}
            className="card block w-full border-amber-400/40 bg-gradient-to-br from-amber-50 to-white p-5 text-left transition hover:border-amber-400 disabled:opacity-40 dark:border-amber-400/25 dark:from-amber-400/10 dark:to-zinc-900/60"
          >
            <div className="flex items-center gap-2 font-semibold">
              <Gem size={16} className="text-amber-500 dark:text-amber-300" /> 温习已掌握的词
            </div>
            <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
              随机抽 25 个已入册的词做多题型练习 —— 只巩固，不测验。已掌握 {mastered.length} 词。
            </p>
          </button>

          <div className="card p-5">
            <div className="flex items-center gap-2 font-semibold">
              <BookOpen size={16} className="text-amber-500 dark:text-amber-300" /> 探索词库
            </div>
            <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
              精听一个主题里你还没学过的词，配合抄写、冠词、听写等题型；读完可一键建成下一份 Headlist。
            </p>
            <div className="mt-4">
              <BankCategoryGroups
                categories={BANK}
                onSelect={(c) => startExplore(c.id)}
                countFor={(c) => {
                  const fresh = c.entries.filter((e) => !used.has(normalizeDe(e.german))).length
                  return { label: fresh === 0 ? '✓' : String(fresh), disabled: fresh === 0 }
                }}
                searchPlaceholder="搜索主题或词条…"
              />
            </div>
            {importedDecks.length > 0 && (
              <div className="mt-4 border-t border-zinc-100 pt-4 dark:border-white/5">
                <div className="mb-2 text-xs font-medium text-amber-600 dark:text-amber-300">已导入</div>
                <div className="flex flex-wrap gap-1.5">
                  {importedDecks.map((deck) => (
                    <button
                      key={deck.id}
                      onClick={() => startImported(deck.id)}
                      disabled={!notesReady}
                      className="chip border border-zinc-200 text-zinc-600 hover:border-amber-400/60 hover:text-amber-600 disabled:opacity-40 dark:border-white/10 dark:text-zinc-300 dark:hover:text-amber-300"
                    >
                      {deck.name}
                      {deck.level && <span className="opacity-70">{deck.level}</span>}
                      <span className="tabular-nums opacity-50">{deck.noteCount}</span>
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-zinc-400">这些词来自你本机导入的牌组，和内置词库分开。有原声就播放牌组里的音频。</p>
              </div>
            )}
          </div>

          <section className="card w-full p-5">
            <div className="flex items-center gap-2 font-semibold">
              <MapPin size={16} className="text-amber-500 dark:text-amber-300" /> 生活场景
            </div>
            <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
              把词句放进正在发生的小事里听、跟读、再练。现有词库和练习入口都还在。
            </p>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {SCENES.map((scene) => (
                <Link
                  key={scene.id}
                  to={`/scene/${scene.id}`}
                  className="card block w-full p-3 text-left transition hover:border-amber-400/60"
                >
                  <div className="text-sm font-semibold">{scene.title}</div>
                  <p className="mt-1 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">{scene.hook}</p>
                </Link>
              ))}
            </div>
          </section>

          <button onClick={() => setMode('match')} className="card block w-full p-5 text-left transition hover:border-amber-400/60">
            <div className="flex items-center gap-2 font-semibold">
              <Link2 size={16} className="text-amber-500 dark:text-amber-300" /> 连线
            </div>
            <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
              左词右义点选配对，一轮 5–8 对（词少也可以更少）。可选已掌握的词、词库主题、已导入牌组或正在抄写的 Headlist。
            </p>
          </button>

          <div className="card w-full p-5">
            <div className="flex items-center gap-2 font-semibold">
              <TextCursorInput size={16} className="text-amber-500 dark:text-amber-300" /> 句子补齐
            </div>
            <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
              用当前词源里的例句练习。没有例句的词会跳过，不会凭空造句。
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                onClick={() => setMode('cloze')}
                className="card block w-full p-3 text-left transition hover:border-amber-400/60"
              >
                <div className="flex items-center gap-1.5 text-sm font-semibold">
                  <TextCursorInput size={14} className="text-amber-500 dark:text-amber-300" /> 补缺
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">看例句，把空出来的词填上。</p>
              </button>
              <button
                onClick={() => setMode('listen')}
                className="card block w-full p-3 text-left transition hover:border-amber-400/60"
              >
                <div className="flex items-center gap-1.5 text-sm font-semibold">
                  <ListOrdered size={14} className="text-amber-500 dark:text-amber-300" /> 组句
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">听例句，按顺序点回散落的单词。</p>
              </button>
            </div>
          </div>

          <button
            onClick={() => {
              unlockMobileSpeech()
              const masteredPool = mastered.map(spellable).filter((q): q is SpellQ => q !== null)
              const q = pickSpellQuestion(masteredPool)
              const { rate, voiceURI } = useStore.getState().settings
              void speakSequence(toSpelling(q.word), { rate, voiceURI, gapMs: 450 })
              setSpellBoot({ q, alreadyPlaying: true })
              setMode('spell')
            }}
            className="card block w-full p-5 text-left transition hover:border-amber-400/60"
          >
            <div className="flex items-center gap-2 font-semibold">
              <Keyboard size={16} className="text-amber-500 dark:text-amber-300" /> 字母听写
            </div>
            <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
              播放单词的逐字母拼写（be, ce, eff, jot…），写下听到的词 —— 练德语字母名。词源优先用你已掌握的词。
            </p>
          </button>

          <button
            onClick={() => {
              unlockMobileSpeech()
              const n = Math.floor(Math.random() * 21)
              void speak(numberToGerman(n))
              setNumberBoot({ n, rangeId: 'basic', alreadyPlaying: true })
              setMode('numbers')
            }}
            className="card block w-full p-5 text-left transition hover:border-amber-400/60"
          >
            <div className="flex items-center gap-2 font-semibold">
              <Hash size={16} className="text-amber-500 dark:text-amber-300" /> 数字训练
            </div>
            <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
              听音辨数 · 看数写词 · 数字串听力（电话号码式）· 数字表 · 0–9999 任意数字合成发音。
            </p>
          </button>

          <p className="px-2 text-center text-[11px] leading-relaxed text-zinc-400 dark:text-zinc-600">
            教学模式可以听，也可以跟读。列表在冷却、还不能蒸馏时，这里练过的词计入今日目标。
            冷却中的那一份列表仍然不在这里出现，避免把刚抄的词提前复习掉。
          </p>
        </motion.div>
      </div>
    )

  // ── 读完 ──
  if (finished)
    return (
      <div className="p-safe flex min-h-dvh items-center justify-center">
        <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="card w-full max-w-md p-7 text-center">
          {mode === 'review' ? (
            <>
              <Gem size={26} className="mx-auto mb-3 text-amber-500 dark:text-amber-300" />
              <h1 className="text-xl font-bold tracking-tight">温习完成</h1>
              <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
                练完了 {pool.length} 个已入册的词 —— 长期记忆需要偶尔浇浇水。
              </p>
              <div className="mt-6 flex gap-2">
                <button className="btn btn-ghost flex-1" onClick={() => nav('/')}>
                  回到仪表盘
                </button>
                <button className="btn btn-gold flex-1" onClick={startReview}>
                  <RefreshCw size={15} /> 再抽一批
                </button>
              </div>
            </>
          ) : (
            <>
              <BookOpen size={26} className="mx-auto mb-3 text-amber-500 dark:text-amber-300" />
              <h1 className="text-xl font-bold tracking-tight">这批生词练完了</h1>
              <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
                {pool.length} 个「{catName}」新词多过了一遍。喜欢的话，把它们变成下一份 Headlist。
              </p>
              <div className="mt-6 space-y-2">
                <button className="btn btn-gold w-full" onClick={createFromExplore} disabled={pool.length === 0}>
                  <PlusCircle size={15} /> 将这 {pool.length} 词建成 Headlist 并抄写
                </button>
                <div className="flex gap-2">
                  <button
                    className="btn btn-ghost flex-1"
                    onClick={() => {
                      if (importedDeck) startImported(importedDeck.id, pool[pool.length - 1]?.sourceGuid)
                      else if (theme) startExplore(theme)
                    }}
                  >
                    {importedDeck ? <ArrowRight size={15} /> : <Shuffle size={15} />} {importedDeck ? '下一批' : '换一批'}
                  </button>
                  <button className="btn btn-ghost flex-1" onClick={() => setMode(null)}>
                    换主题
                  </button>
                </div>
              </div>
            </>
          )}
        </motion.div>
      </div>
    )

  // ── 学习流（教学 / 练习）──
  const sessionKey = `${idx}|${card?.sourceGuid ?? ''}|${card?.german ?? ''}`

  if (pool.length === 0)
    return (
      <div className="p-safe flex min-h-dvh flex-col items-center justify-center gap-4 text-center">
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          {mode === 'review' ? '还没有已掌握的词 —— 先去蒸馏几份列表吧。' : '这个主题的词都已在你的学习中，换一个主题试试。'}
        </p>
        <button className="btn btn-ghost" onClick={() => setMode(null)}>
          返回选择
        </button>
        <Link to="/new" className="btn btn-gold">
          <PlusCircle size={15} /> 从词库创建 Headlist
        </Link>
      </div>
    )

  if (practice)
    return (
      <div ref={practiceShellRef} className="practice-shell safe-top bg-zinc-50 dark:bg-[#0c0c0e]">
        <div className="px-5 pt-5">
          <div className="mx-auto flex max-w-2xl items-center gap-3">
            <button onClick={() => setMode(null)} className="cursor-pointer rounded-lg p-1.5 text-zinc-400 transition hover:text-zinc-700 dark:hover:text-zinc-200">
              <X size={18} />
            </button>
            <span className="shrink-0 text-xs tabular-nums text-zinc-400">
              {mode === 'review' ? '温习' : `探索 · ${catName}`} · {idx + 1} / {pool.length}
            </span>
            <Bar pct={(idx + 1) / pool.length} gold />
            <span className="shrink-0 text-xs tabular-nums text-amber-500 dark:text-amber-300">{solved.size} 已练习</span>
            <span className="flex-1" />
            <div className="flex shrink-0 gap-1">
              <button
                onClick={() => setSettings({ studyMode: 'teach' })}
                className="chip border border-zinc-200 px-2.5 py-1 text-[11px] text-zinc-500 dark:border-white/10 dark:text-zinc-400"
              >
                教学
              </button>
              <button
                onClick={() => setSettings({ studyMode: 'practice' })}
                className="chip border border-amber-400/60 bg-amber-400/10 px-2.5 py-1 text-[11px] text-amber-600 dark:text-amber-300"
              >
                练习
              </button>
            </div>
          </div>
        </div>

        <div className="word-scroll flex flex-1 items-center justify-center px-5 pt-6">
          <ExerciseCard key={`${idx}-${card.german}`} entry={card} ex={ex!} onSolved={() => { recordStudy(1); advance(true) }} />
        </div>

        <div className="word-nav">
          <div className="mx-auto flex max-w-xl items-center gap-3">
            <button
              onClick={() => (idx > 0 ? setIdx(idx - 1) : undefined)}
              disabled={idx === 0}
              className="btn btn-ghost transport-skip h-11 w-11 shrink-0 px-0"
              aria-label="上一词"
              title="上一词"
            >
              <SkipBack size={20} />
            </button>
            <button onClick={() => advance(true)} className="btn btn-ghost h-12 flex-1 text-xs">
              跳过此题
            </button>
          </div>
          <p className="shortcut-hint mt-1.5 text-center text-[11px] text-zinc-400 dark:text-zinc-600">
            {solved.has(idx) ? 'Enter / → 继续' : '解出这道题自动翻页'}
            {' '}—— <span className="kbd">S</span> 朗读
            <span className="kbd ml-1">D</span> 慢速
          </p>
        </div>
      </div>
    )

  // 教学卡：10/80/10 外壳。顶栏放标题、退出、教学/练习；牌桌用 Swiper cards 做 3D 翻卡；
  // 底栏是三个较窄的等权胶囊。几分之几钉在扑克牌角落。
  return (
    <div className="teach-shell">
      <div className="teach-top-bar">
        <button type="button" onClick={() => setMode(null)} aria-label="关闭" title="关闭" className="teach-action-close">
          <X size={15} />
        </button>
        <span className="teach-action-title">{mode === 'review' ? '温习' : `探索 · ${catName}`}</span>
        <div className="teach-mode-switch">
          <button
            onClick={() => setSettings({ studyMode: 'teach' })}
            className="chip border border-amber-400/60 bg-amber-400/10 text-amber-600 dark:text-amber-300"
          >
            教学
          </button>
          <button
            onClick={() => setSettings({ studyMode: 'practice' })}
            className="chip border border-zinc-200 text-zinc-500 dark:border-white/10 dark:text-zinc-400"
          >
            练习
          </button>
        </div>
      </div>

      <div className="teach-stage">
        <TeachCardSwiper
          items={pool}
          index={idx}
          onIndexChange={(next) => goToTeachCard(next)}
          onFinish={() => goToTeachCard(pool.length)}
          onSettled={onTeachCardSettled}
          getKey={(c, i) => c.sourceGuid ?? `${c.german}-${i}`}
          renderItem={(c, i) => (
            <div className="teach-poker">
              <span className="teach-card-frac tabular-nums">
                {i + 1} / {pool.length}
              </span>
              <div className="teach-poker-body">
                <DeckImage deckId={c.sourceDeckId} name={c.imageName} load={shouldRenderTeachCardMedia(i, mediaIdx)} />
                <h2 className="px-2 text-4xl font-bold tracking-tight sm:text-5xl">{c.german}</h2>
                <IpaLine text={c.german} ipa={c.ipa} fromImport={c.fromImport} />
                <div className="teach-poker-reveal mt-4">
                  <Gloss>{c.zh}</Gloss>
                </div>
                <div className="teach-example-slot">
                  <ExampleList examples={c.examples} fallback={c.example} deckId={c.sourceDeckId} allowShadow />
                </div>
                <div className="teach-poker-reveal">
                  <GrammarLine grammar={c.grammar} level={c.level} />
                </div>
                <TtsNotice text={c.german} />
              </div>
            </div>
          )}
        />
      </div>

      <div className="teach-action-bar">
        <div className="teach-capsules">
          {(() => {
            const normal = capsuleChrome(speechUi, 'normal', card.audioName ? '牌组原声' : '常速朗读')
            const slow = capsuleChrome(speechUi, 'slow', card.audioName ? '牌组原声慢放' : '慢速朗读')
            return (
              <>
          <button
            type="button"
            onPointerDown={() => primeDeckAudio()}
            onClick={() => void speakEntry(card)}
            className={`teach-capsule ${normal.glow ? 'transport-playing' : ''}`}
            title={normal.ariaLabel}
            aria-label={normal.ariaLabel}
          >
            <Volume2 size={16} />
            <span>常速</span>
            {normal.badge ? <span className="teach-audio-badge" aria-hidden="true" /> : null}
          </button>
          <button
            type="button"
            onPointerDown={() => primeDeckAudio()}
            onClick={() => void speakEntry(card, settings.slowRate)}
            className={`teach-capsule ${slow.glow ? 'transport-playing' : ''}`}
            title={slow.ariaLabel}
            aria-label={slow.ariaLabel}
          >
            <Turtle size={16} />
            <span>慢速</span>
            {slow.badge ? <span className="teach-audio-badge" aria-hidden="true" /> : null}
          </button>
              </>
            )
          })()}
          <ShadowRead
            text={card.german}
            sourceDeckId={card.sourceDeckId}
            audioName={card.audioName}
            sessionKey={sessionKey}
            capsule
            label="跟读"
          />
        </div>
        <p className="shortcut-hint mt-0.5 text-center text-[11px] text-zinc-400 dark:text-zinc-600">
          左右滑动或 ← / → 翻卡；<span className="kbd">S</span> 朗读 <span className="kbd">D</span> 慢速。觉得记住了再切到「练习」。
        </p>
      </div>
    </div>
  )

}


function CourseHomeCard() {
  const progress = loadCourseProgress()
  const cta = homePrimaryCta(progress)
  const done = completedCount(progress)
  const errs = unresolvedErrors(progress)
  const cur = currentUnitId(progress)

  const primary = (() => {
    if (cta.kind === 'errors') return { to: '/course/errors', label: `${cta.label}（${cta.count}）` }
    if (cta.kind === 'due') return { to: '/course/review', label: `${cta.label}（${cta.count}）` }
    if (cta.kind === 'recent') return { to: '/course/review', label: cta.label }
    if (cta.kind === 'start' || cta.kind === 'continue') return { to: `/course/${cta.unitId}`, label: cta.label }
    return { to: '/study', label: cta.label }
  })()

  return (
    <section className="card w-full border-amber-400/50 bg-gradient-to-br from-amber-50 via-white to-white p-5 dark:border-amber-400/30 dark:from-amber-400/15 dark:via-zinc-900/80 dark:to-zinc-900/60">
      <div className="flex items-center gap-2 font-semibold">
        <BookOpen size={16} className="text-amber-500 dark:text-amber-300" /> 课程
      </div>
      <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
        按顺序完成每一课，听说读写搭配练。学过的内容会拿来复习，错题会单独记下。
      </p>
      <div className="mt-3 flex items-baseline justify-between gap-2">
        <div className="text-base font-semibold tracking-tight">{A1_COURSE.title}</div>
        <div className="text-xs tabular-nums text-zinc-500">已完成 {done} / 6 课</div>
      </div>
      <ul className="mt-3 space-y-1.5">
        {A1_UNITS.map((unit) => {
          const completed = isUnitCompleted(progress, unit.id)
          const unlocked = isUnitUnlocked(progress, unit.id)
          const isCurrent = cur === unit.id
          return (
            <li key={unit.id}>
              {unlocked ? (
                <Link
                  to={`/course/${unit.id}`}
                  className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-sm transition hover:bg-amber-400/10 ${
                    isCurrent ? 'bg-amber-400/10 font-semibold text-amber-700 dark:text-amber-300' : ''
                  }`}
                >
                  <span>
                    {completed ? '✓ ' : isCurrent ? '● ' : ''}
                    {unit.order}. {unit.title}
                  </span>
                  <span className="text-[11px] text-zinc-400">{completed ? '已完成' : isCurrent ? '当前' : '可学'}</span>
                </Link>
              ) : (
                <div className="flex items-center justify-between rounded-lg px-2.5 py-2 text-sm text-zinc-400">
                  <span>
                    {unit.order}. {unit.title}
                  </span>
                  <span className="text-[11px]">完成上一课后解锁</span>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <div className="mt-4 flex flex-col gap-2">
        {cta.kind !== 'done' ? (
          <Link to={primary.to} className="btn btn-gold w-full">
            {primary.label}
          </Link>
        ) : (
          <div className="rounded-xl bg-emerald-50 px-3 py-2 text-center text-sm text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300">
            全部完成 · 可以复习或练错题
          </div>
        )}
        {errs.length > 0 && cta.kind !== 'errors' && (
          <Link to="/course/errors" className="btn btn-ghost w-full">
            错题本（{errs.length}）
          </Link>
        )}
        {errs.length === 0 && done > 0 && (
          <Link to="/course/errors" className="btn btn-ghost w-full text-zinc-500">
            错题本
          </Link>
        )}
      </div>
    </section>
  )
}

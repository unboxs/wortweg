import { startTransition, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowRight, BookA, BookOpen, CalendarCheck, Gem, Headphones, Hash, Keyboard, Layers, Link2, ListOrdered, Map as MapIcon, MapPin, PlusCircle, RefreshCw, Shuffle, SkipBack, Swords, TextCursorInput, Turtle, Volume2, X } from 'lucide-react'
import { useStore, type NewEntrySeed } from '../store'
import type { Entry } from '../types'
import { useSpeech } from '../hooks/useSpeech'
import { useVisualViewportLock } from '../hooks/useVisualViewportLock'
import { useImportedDecks } from '../hooks/useImportedDecks'
import { prefetchDeckAudio, primeDeckAudio } from '../lib/apkg/playback'
import { scheduleTeachIdleWork, shouldRenderTeachCardMedia } from '../lib/teach-gesture'
import { capsuleChrome } from '../lib/teach-playback-ui'
import { prefersFinePointer } from '../lib/teach-swipe-hint'
import { speakSequence, unlockMobileSpeech } from '../lib/tts'
import { pickSpellQuestion, spellable, toSpelling, type SpellQ } from '../lib/spell-dictation'
import { numberToGerman, type RangeId } from '../lib/numbers'
import { dayKey } from '../lib/goldlist'
import { buildExercise, shuffle, type ExEntry } from '../lib/exercises'
import { takeInDeckOrder } from '../lib/apkg/order'
import { listNotes } from '../lib/apkg/storage'
import { noteToSeed } from '../lib/apkg/seed'
import type { StoredNote } from '../lib/apkg/types'
import { useWordBank } from '../hooks/useWordBank'
import { DeckImage, ExampleList, GrammarLine } from '../components/ImportedBits'
import { IpaLine } from '../components/IpaLine'
import { Gloss } from '../components/Gloss'
import { TtsNotice } from '../components/TtsNotice'
import { ShadowRead } from '../components/ShadowRead'
import TeachCardSwiper from '../components/TeachCardSwiper'
import AnkiLessonCard from '../components/AnkiLessonCard'
import VerbQuest from './VerbQuest'
import { CourseHomeCard } from '../components/CoursePath'
import { isShadowDialogOpen } from '../lib/shadow-session'
import { decideTeachAutoplay } from '../lib/teach-autoplay'
import { Bar, Modal } from '../components/ui'
import NumberTrainer from '../components/NumberTrainer'
import MatchGame from '../components/MatchGame'
import ExerciseCard from '../components/ExerciseCard'
import SpellDictation from '../components/SpellDictation'
import SentencePractice from '../components/SentencePractice'
import BankCategoryGroups from '../components/BankCategoryGroups'
import BankVocabPanel from '../components/BankVocabPanel'
import WordBreakdown from '../components/WordBreakdown'
import { buildWordMaps } from '../lib/word-structure'
import ApkgImporter from '../components/ApkgImporter'
import {
  ANKI_STUDY_EMPTY,
  ANKI_STUDY_LOADING,
  ANKI_STUDY_TITLE,
  ankiStudyView,
} from '../lib/anki-study-entry'
import {
  forgetImportedDeck,
  getImportedDecks,
  reloadImportedDecks,
  restoreImportedDecks,
} from '../hooks/useImportedDecks'
import { revokeDeckObjectUrls } from '../lib/apkg/playback'
import { commitDeckRemoval } from '../lib/apkg/remove-deck'
import { deleteDeck } from '../lib/apkg/storage'
import { BANK_LEARNED_CHANGED_EVENT, loadBankLearned } from '../lib/bank-learned'
import { bankPathFromCategories } from '../lib/bank-path-order'
import {
  currentChapterNumber,
  loadBankPathReview,
  loadCompletedChapters,
  reviewPoolWords,
} from '../lib/bank-path-review'
import { activeCourseIdOf, currentUnitId, loadCourseProgress } from '../lib/course-progress'
import { graduatedHeads } from '../lib/word-mastery-score'
import { loadWordSkillStats } from '../lib/bank-answer-events'
import { ALL_UNITS } from '../data/courses/catalog'
import { masteredHeads, wordHeadKey } from '../lib/word-mastery'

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
  const { categories: BANK } = useWordBank()
  const wordMaps = useMemo(
    () => buildWordMaps(BANK.flatMap((c) => c.entries.map((e) => ({ categoryId: c.id, german: e.german, zh: e.zh })))),
    [BANK],
  )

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
  const [homeTab, setHomeTab] = useState<'quest' | 'course' | 'bank' | 'anki'>(() => {
    const tab = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('tab') : null
    return tab === 'bank' || tab === 'quest' || tab === 'anki' ? tab : 'course'
  })
  const [planOpen, setPlanOpen] = useState(false)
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
  // 统一词形「已会」集合：Goldlist 在册词 + 背单词已学键。Anki 外来卡与词库探索
  // 都按词形键去重（der Käse 与 Käse 视为同一词），背单词新标记时经事件刷新。
  const [bankLearnedTick, setBankLearnedTick] = useState(0)
  useEffect(() => {
    const onChange = () => setBankLearnedTick((n) => n + 1)
    window.addEventListener(BANK_LEARNED_CHANGED_EVENT, onChange)
    return () => window.removeEventListener(BANK_LEARNED_CHANGED_EVENT, onChange)
  }, [])
  const knownHeads = useMemo(() => {
    const heads = masteredHeads({
      bankLearned: loadBankLearned(),
      goldlistGerman: lists.flatMap((l) => l.entries.map((e) => e.german)),
    })
    // 掌握分达标词（正确率 + 记忆保持率）也算已会，不再作为新词出现。
    for (const h of graduatedHeads(loadWordSkillStats(), loadBankPathReview())) heads.add(h)
    return heads
  },
    // bankLearnedTick 变化表示背单词已学集合已变，需重算
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lists, bankLearnedTick],
  )
  /** 每套牌组里已会的张数（按统一词形计），供书架展示，不改变外来内容。 */
  const deckKnownCounts = useMemo(() => {
    const out: Record<string, { known: number; total: number }> = {}
    for (const deck of importedDecks) {
      const notes = noteBank.get(deck.id) ?? []
      out[deck.id] = {
        known: notes.filter((n) => knownHeads.has(wordHeadKey(n.german))).length,
        total: notes.length,
      }
    }
    return out
  }, [importedDecks, noteBank, knownHeads])

  /** 今日计划：到期复习数（背单词阶梯池）+ 当前课程单元 + 当前背单词章节。 */
  const todayPlan = useMemo(() => {
    const dueCount =
      BANK.length > 0
        ? reviewPoolWords({
            chapters: bankPathFromCategories(BANK),
            learned: loadBankLearned(),
            review: loadBankPathReview(),
            today: dayKey(),
            mode: 'due',
            limit: Number.MAX_SAFE_INTEGER,
          }).length
        : 0
    const progress = loadCourseProgress()
    const unitId = currentUnitId(progress, activeCourseIdOf(progress))
    const unit = unitId ? ALL_UNITS.find((u) => u.id === unitId) : undefined
    const chapters = bankPathFromCategories(BANK)
    const chapter = chapters.length ? currentChapterNumber(chapters.length, loadCompletedChapters()) : 0
    return { dueCount, unitId, unitTitle: unit?.title, chapter }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [BANK, bankLearnedTick, homeTab])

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
    const fresh = cat.entries.filter((e) => !knownHeads.has(wordHeadKey(e.german)))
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
    const fresh = notes.filter((note) => !knownHeads.has(wordHeadKey(note.german)))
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
      // Anki 通用外壳没有 swiper settle，按钮/键盘换卡在这里补读。
      if (importedDeck && next >= 0 && next < pool.length) {
        startTeachAutoplay(next)
        queuePrefetch(next)
      }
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
      <div className="study-home flex min-h-dvh flex-col">
        <header className="study-home-topbar">
          <div className="study-home-topbar-inner">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-lg font-bold tracking-tight">
                <Headphones size={20} className="text-[#58cc02]" />
                学习模式
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {homeTab !== 'bank' ? (
                  <button
                    type="button"
                    className="btn btn-ghost h-9 text-xs"
                    aria-label="今日计划"
                    onClick={() => setPlanOpen(true)}
                  >
                    <CalendarCheck size={15} />
                    今日计划{todayPlan.dueCount > 0 ? ` · 到期${todayPlan.dueCount}` : ''}
                  </button>
                ) : null}
                <button type="button" onClick={() => nav('/')} className="btn btn-ghost h-9">
                  <X size={15} /> 退出
                </button>
              </div>
            </div>
            <div className="study-home-tabs" role="tablist" aria-label="学习模式分区">
              <button
                type="button"
                role="tab"
                id="study-tab-quest"
                aria-controls="study-panel-quest"
                aria-selected={homeTab === 'quest'}
                aria-label="变位大冒险"
                title="变位大冒险"
                className={`study-home-tab ${homeTab === 'quest' ? 'study-home-tab--active' : ''}`}
                onClick={() => setHomeTab('quest')}
              >
                <span className="study-home-tab-inner">
                  <Swords size={18} className="study-home-tab-icon" aria-hidden />
                  <span className="study-home-tab-label">变位大冒险</span>
                </span>
              </button>
              <button
                type="button"
                role="tab"
                id="study-tab-course"
                aria-controls="study-panel-course"
                aria-selected={homeTab === 'course'}
                aria-label="课程"
                title="课程"
                className={`study-home-tab ${homeTab === 'course' ? 'study-home-tab--active' : ''}`}
                onClick={() => setHomeTab('course')}
              >
                <span className="study-home-tab-inner">
                  <MapIcon size={18} className="study-home-tab-icon" aria-hidden />
                  <span className="study-home-tab-label">课程</span>
                </span>
              </button>
              <button
                type="button"
                role="tab"
                id="study-tab-bank"
                aria-controls="study-panel-bank"
                aria-selected={homeTab === 'bank'}
                aria-label="背单词"
                title="背单词"
                className={`study-home-tab ${homeTab === 'bank' ? 'study-home-tab--active' : ''}`}
                onClick={() => setHomeTab('bank')}
              >
                <span className="study-home-tab-inner">
                  <BookA size={18} className="study-home-tab-icon" aria-hidden />
                  <span className="study-home-tab-label">背单词</span>
                </span>
              </button>
              <button
                type="button"
                role="tab"
                id="study-tab-anki"
                aria-controls="study-panel-anki"
                aria-selected={homeTab === 'anki'}
                aria-label={ANKI_STUDY_TITLE}
                title={ANKI_STUDY_TITLE}
                className={`study-home-tab ${homeTab === 'anki' ? 'study-home-tab--active' : ''}`}
                onClick={() => setHomeTab('anki')}
              >
                <span className="study-home-tab-inner">
                  <Layers size={18} className="study-home-tab-icon" aria-hidden />
                  <span className="study-home-tab-label">{ANKI_STUDY_TITLE}</span>
                </span>
              </button>
            </div>
          </div>
        </header>

        <motion.div
          initial={{ opacity: 0, ...(homeTab === 'course' ? {} : { y: 12 }) }}
          animate={{ opacity: 1, ...(homeTab === 'course' ? {} : { y: 0 }) }}
          className={`mx-auto w-full flex-1 pb-8 ${
            homeTab === 'course' ? 'pt-0' : 'pt-3'
          } ${homeTab === 'anki' ? 'max-w-lg space-y-4 px-4' : ''}`}
        >
          {homeTab === 'quest' ? (
            <div
              role="tabpanel"
              id="study-panel-quest"
              aria-labelledby="study-tab-quest"
              className="w-full"
            >
              <VerbQuest embedded />
            </div>
          ) : homeTab === 'course' ? (
            <div
              role="tabpanel"
              id="study-panel-course"
              aria-labelledby="study-tab-course"
              className="w-full"
            >
              <CourseHomeCard />
              <p className="mx-auto mt-4 max-w-lg px-4 text-center text-[11px] leading-relaxed text-zinc-400">
                课程脊梁为《走遍德国》A1 Lektion 1–3（GermanGarden 笔记）。练过的词会计入今日目标。
              </p>
            </div>
          ) : homeTab === 'bank' ? (
            <div
              role="tabpanel"
              id="study-panel-bank"
              aria-labelledby="study-tab-bank"
              className="w-full"
            >
              <BankVocabPanel />
            </div>
          ) : (
            <div
              role="tabpanel"
              id="study-panel-anki"
              aria-labelledby="study-tab-anki"
            >
              <MyDecksCourseEntries
                decks={importedDecks}
                catalogReady={decksReady}
                ready={decksReady && notesReady}
                knownCounts={deckKnownCounts}
                onOpen={(deckId) => startImported(deckId)}
              />
            </div>
          )}
        </motion.div>

        <Modal open={planOpen} title="今日计划" onClose={() => setPlanOpen(false)}>
          <div className="space-y-2">
            <p className="text-xs text-zinc-400">先清到期，再学新词，最后推进一节课程。</p>
            <button
              type="button"
              className="btn btn-gold min-h-12 w-full"
              disabled={todayPlan.dueCount === 0}
              onClick={() => {
                setPlanOpen(false)
                setHomeTab('bank')
              }}
            >
              到期复习 {todayPlan.dueCount} 词
            </button>
            {todayPlan.chapter > 0 ? (
              <button
                type="button"
                className="btn btn-ghost min-h-12 w-full"
                onClick={() => {
                  setPlanOpen(false)
                  setHomeTab('bank')
                }}
              >
                第 {todayPlan.chapter} 章新词
              </button>
            ) : null}
            {todayPlan.unitId ? (
              <button
                type="button"
                className="btn btn-ghost min-h-12 w-full"
                onClick={() => {
                  setPlanOpen(false)
                  nav(`/course/${todayPlan.unitId}`)
                }}
              >
                <span className="min-w-0 truncate">继续课程 · {todayPlan.unitTitle}</span>
              </button>
            ) : null}
          </div>
        </Modal>
      </div>
    )

  // ── 读完 ──
  if (finished)
    return (
      <div className="p-safe flex min-h-dvh items-center justify-center">
        <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="card w-full max-w-md p-7 text-center">
          {mode === 'review' ? (
            <>
              <Gem size={26} className="mx-auto mb-3 text-duo" />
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
              <BookOpen size={26} className="mx-auto mb-3 text-duo" />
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
            <span className="shrink-0 text-xs tabular-nums text-duo">{solved.size} 已练习</span>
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
                className="chip border border-[#58cc02]/60 bg-duo-soft px-2.5 py-1 text-[11px] text-duo"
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

  // Anki 导入牌组教学：duo-lesson-shell + 普通 .card，无横向拖卡（COM-38）
  if (importedDeck) {
    return (
      <div className="anki-lesson-shell duo-lesson-shell p-safe bg-[var(--duo-bg)]">
        <header className="duo-lesson-top flex items-center justify-between gap-3 px-4">
          <button
            type="button"
            onClick={() => setMode(null)}
            aria-label="关闭"
            title="关闭"
            className="btn btn-ghost flex h-8 w-8 shrink-0 items-center justify-center rounded-full p-0"
          >
            <X size={15} />
          </button>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold">{catName}</div>
            <div className="text-xs tabular-nums text-zinc-500">第 {idx + 1} / 共 {pool.length}</div>
          </div>
          <div className="flex shrink-0 gap-1">
            <button
              type="button"
              onClick={() => setSettings({ studyMode: 'teach' })}
              className="chip border border-[#58cc02]/60 bg-duo-soft text-duo"
            >
              教学
            </button>
            <button
              type="button"
              onClick={() => setSettings({ studyMode: 'practice' })}
              className="chip border border-zinc-200 text-zinc-500 dark:border-white/10 dark:text-zinc-400"
            >
              练习
            </button>
          </div>
        </header>

        <main className="anki-lesson-main duo-lesson-main flex flex-1 flex-col px-4">
          <AnkiLessonCard card={card} loadImage className="anki-lesson-card" />
        </main>

        <div className="anki-icon-footer duo-lesson-footer mt-auto flex gap-2 px-4">
          <button
            type="button"
            className="btn btn-ghost"
            disabled={idx <= 0}
            aria-label="上一张"
            title="上一张"
            onPointerDown={() => { primeDeckAudio(); unlockMobileSpeech() }}
            onClick={() => { if (idxRef.current > 0) goToTeachCard(idxRef.current - 1) }}
          >
            <SkipBack size={20} />
          </button>
          {(() => {
            const normal = capsuleChrome(speechUi, 'normal', card.audioName ? '牌组原声' : '常速朗读')
            const slow = capsuleChrome(speechUi, 'slow', card.audioName ? '牌组原声慢放' : '慢速朗读')
            return (
              <>
                <button
                  type="button"
                  onPointerDown={() => primeDeckAudio()}
                  onClick={() => void speakEntry(card)}
                  className={`btn ${normal.glow ? 'transport-playing' : ''}`}
                  title={normal.ariaLabel}
                  aria-label={normal.ariaLabel}
                >
                  <Volume2 size={20} />
                  {normal.badge ? <span className="teach-audio-badge" aria-hidden="true" /> : null}
                </button>
                <button
                  type="button"
                  onPointerDown={() => primeDeckAudio()}
                  onClick={() => void speakEntry(card, settings.slowRate)}
                  className={`btn ${slow.glow ? 'transport-playing' : ''}`}
                  title={slow.ariaLabel}
                  aria-label={slow.ariaLabel}
                >
                  <Turtle size={20} />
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
          <button
            type="button"
            className="btn btn-gold"
            aria-label="下一张"
            title="下一张"
            onPointerDown={() => { primeDeckAudio(); unlockMobileSpeech() }}
            onClick={() => goToTeachCard(idxRef.current + 1 >= pool.length ? pool.length : idxRef.current + 1)}
          >
            <ArrowRight size={20} />
          </button>
        </div>
      </div>
    )
  }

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
            className="chip border border-[#58cc02]/60 bg-duo-soft text-duo"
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
                <WordBreakdown german={c.german} wordMaps={wordMaps} />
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
          {prefersFinePointer()
            ? '拖动卡片或按 ← / → 翻卡；'
            : '左右滑动或 ← / → 翻卡；'}
          <span className="kbd">S</span> 朗读 <span className="kbd">D</span> 慢速。觉得记住了再切到「练习」。
        </p>
      </div>
    </div>
  )

}



function bookCoverColor(deckId: string): string {
  const palette = ['#b45309', '#0f766e', '#1d4ed8', '#7c3aed', '#be123c', '#a16207', '#0369a1', '#9f1239']
  let h = 0
  for (let i = 0; i < deckId.length; i++) h = (h * 31 + deckId.charCodeAt(i)) >>> 0
  return palette[h % palette.length]
}

function MyDecksCourseEntries({
  decks,
  catalogReady,
  ready,
  knownCounts,
  onOpen,
}: {
  decks: { id: string; name: string; level?: string; noteCount: number }[]
  catalogReady: boolean
  ready: boolean
  /** 按统一词形已会的张数（外来卡牌只做展示与去重，不改内容） */
  knownCounts?: Record<string, { known: number; total: number }>
  onOpen: (deckId: string) => void
}) {
  const view = ankiStudyView(catalogReady, decks.length)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [pendingDelete, setPendingDelete] = useState<{ id: string; name: string } | null>(null)
  const [removing, setRemoving] = useState(false)
  const [removeError, setRemoveError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const confirmRemove = async () => {
    const deck = pendingDelete
    if (!deck || removing) return
    setRemoving(true)
    setRemoveError(null)
    setNotice(null)
    const result = await commitDeckRemoval(deck, {
      deleteDeck,
      forget: forgetImportedDeck,
      restore: restoreImportedDecks,
      current: getImportedDecks,
      reload: reloadImportedDecks,
    })
    setRemoving(false)
    if (result.ok) {
      revokeDeckObjectUrls(deck.id)
      setNotice(result.message)
      setPendingDelete(null)
      return
    }
    setRemoveError(result.message)
  }

  return (
    <section className="card w-full p-5">
      <div className="flex items-center gap-2 font-semibold">
        <BookOpen size={16} className="text-duo" /> {ANKI_STUDY_TITLE}
      </div>
      {view === 'loading' && (
        <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">{ANKI_STUDY_LOADING}</p>
      )}
      {view === 'empty' && (
        <>
          <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">{ANKI_STUDY_EMPTY}</p>
          <div className="mt-4">
            <ApkgImporter />
          </div>
        </>
      )}
      {view === 'list' && (
        <>
          <div className="anki-bookshelf mt-4">
            {decks.map((deck) => (
              <div key={deck.id} className="anki-book">
                <button
                  type="button"
                  className="anki-book-cover"
                  style={{ background: bookCoverColor(deck.id) }}
                  disabled={!ready}
                  aria-label={deck.name}
                  onClick={() => onOpen(deck.id)}
                >
                  <span className="anki-book-spine" aria-hidden />
                  <span className="anki-book-title">{deck.name}</span>
                  {deck.level ? <span className="anki-book-level">{deck.level}</span> : null}
                </button>
                <div className="anki-book-caption">
                  {deck.noteCount} 张
                  {knownCounts?.[deck.id] && knownCounts[deck.id].known > 0
                    ? ` · 已会 ${knownCounts[deck.id].known}`
                    : ''}
                </div>
                <button
                  type="button"
                  className="btn btn-ghost anki-book-delete h-11 text-sm text-red-600 dark:text-red-300"
                  aria-label={`删除「${deck.name}」`}
                  onClick={() => {
                    setRemoveError(null)
                    setPendingDelete({ id: deck.id, name: deck.name })
                  }}
                >
                  删除
                </button>
              </div>
            ))}
            <div className="anki-book">
              <button
                type="button"
                className="anki-book-add"
                aria-label="导入 Anki 牌组"
                onClick={() => fileInputRef.current?.click()}
              >
                <PlusCircle size={22} />
                <span className="text-xs font-semibold">导入</span>
              </button>
            </div>
          </div>
          {notice && (
            <p role="status" className="mt-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs leading-relaxed text-emerald-800 dark:text-emerald-100">
              {notice}
            </p>
          )}
          {removeError && !pendingDelete && (
            <p role="alert" className="mt-3 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs leading-relaxed text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-200">
              {removeError}
            </p>
          )}
          <div className="mt-4">
            <ApkgImporter fileInputRef={fileInputRef} />
          </div>
        </>
      )}

      <Modal
        open={!!pendingDelete}
        title="删除这套牌组？"
        onClose={() => {
          if (removing) return
          setPendingDelete(null)
        }}
        footer={
          <>
            <button type="button" className="btn btn-ghost h-9" disabled={removing} onClick={() => setPendingDelete(null)}>
              取消
            </button>
            <button type="button" className="btn btn-danger h-9" disabled={removing} onClick={() => void confirmRemove()}>
              {removing ? '正在删除…' : '删除'}
            </button>
          </>
        }
      >
        「{pendingDelete?.name}」的词条、音频和图片会从这台浏览器删掉。已经放进 Headlist 的文字会留下，但原声和图片会失效。
        {removeError && <p className="mt-3 text-xs leading-relaxed text-red-600 dark:text-red-300">{removeError}</p>}
      </Modal>
    </section>
  )
}

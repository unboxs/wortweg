import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { BookA, Check, Flame, Library, PlusCircle, Volume2, X } from 'lucide-react'
import { Modal } from './ui'
import { useWordBank } from '../hooks/useWordBank'
import BankVocabPath from './BankVocabPath'
import { bankPathFromCategories, stripBankArticle } from '../lib/bank-path-order'
import {
  clearBankPathReview,
  currentChapterNumber,
  reviewPoolWords,
  type ReviewPoolMode,
  ensureReviewMigration,
  expandBankPathLearnedKeys,
  loadBankPathReview,
  loadCompletedChapters,
  markChapterCompleted,
  markPathWordFailed,
  markPathWordLearned,
  planBankPathChapters,
  saveBankPathReview,
  BANK_REVIEW_INTERVALS_DAYS,
  BANK_REVIEW_STABLE_STAGE,
  type BankPathChapterPlan,
} from '../lib/bank-path-review'
import { dayKey } from '../lib/goldlist'
import { useSpeech } from '../hooks/useSpeech'
import { useStore, type NewEntrySeed } from '../store'
import { transcribed } from '../lib/exercises'
import { gradeCloze, gradeMatch, makeMatchRound, MATCH_LEFT_KEYS, MATCH_RIGHT_KEYS, matchKeySelection, type MatchRound } from '../lib/practice-games'
import {
  bankLearnedKey,
  loadBankLearned,
  markBankLearned,
  saveBankLearned,
  unmarkBankLearned,
  type BankLearnedKey,
} from '../lib/bank-learned'
import {
  type BankMatchStep,
  type BankRoundStep,
  type BankWordRef,
} from '../lib/bank-vocab-round'
import {
  addBankTestFailed,
  clearTestFailedForWords,
  keysToMarkLearnedOnCorrect,
  loadBankTestFailed,
  splitMatchWords,
} from '../lib/bank-test-unknown'
import {
  appendAnswerEvent,
  baselineFor,
  classifyAnswer,
  loadAnswerEvents,
  loadWordSkillStats,
  retentionStats,
  type AnswerQuality,
} from '../lib/bank-answer-events'
import { graduatedHeads } from '../lib/word-mastery-score'
import { ShadowRead } from './ShadowRead'
import WordBreakdown from './WordBreakdown'
import { buildWordMaps, type WordMaps } from '../lib/word-structure'
import { groupForOverview } from '../lib/word-classify'
import { gradeForAnswer, priorStability, recallProbability, schedulerModelOf } from '../lib/bank-scheduler'
import { playCorrectSound, playWrongSound } from '../lib/sound-fx'
import MemoryCurve from './MemoryCurve'
import { medianOf } from '../lib/memory-curve'
import {
  buildPostLearnSteps,
  buildSingleRetryStep,
  buildTestStepsForWords,
  mergeLearnMarks,
  nextPhaseAfterLearnMarks,
  orderedLearnQueue,
  partitionAfterFilters,
  phaseChip,
  shuffledFilterQueue,
  shuffledLearnQueue,
  weakQueueFromMarks,
  type LearnPhase,
} from '../lib/bank-vocab-learn'
import { primeMobileTtsAudio, unlockMobileSpeech } from '../lib/tts'
import {
  classifyDrillKey,
  isTextInputTarget,
  judgeTypedEnter,
  shouldAutofocusDrillInput,
  typedAnswerMatches,
} from '../lib/drill-shortcuts'

type View = 'home' | 'overview' | 'learn' | 'test' | 'learned'

/**
 * 学习模式 · 背单词：正序 → 乱序 → 不会的正序 → 不会的乱序 → 轮番测试（补词/连线/翻译/默写）。
 * 四轮学习结束不写「已学过」；只有测试答对才写入。测试不会会从已学过删除，并持久化失败记录。
 */
export default function BankVocabPanel() {
  const nav = useNavigate()
  const createList = useStore((s) => s.createList)
  const recordStudy = useStore((s) => s.recordStudy)
  const schedulerModel = schedulerModelOf(useStore((s) => s.settings.schedulerModel))
  const { speak } = useSpeech()
  const { categories: BANK, status: bankStatus, error: bankError } = useWordBank()
  const [learned, setLearned] = useState<Set<BankLearnedKey>>(() => loadBankLearned())
  const [view, setView] = useState<View>('home')

  // 章节概览/学习/测试是页内视图切换（不走路由），全局 ScrollToTop 不触发：
  // 切到新视图时回到顶部，否则会停在上一页的滚动位置（新页更短时被钳在底部）。
  useEffect(() => {
    if (view !== 'home' && typeof window !== 'undefined') window.scrollTo(0, 0)
  }, [view])
  const [activeChapter, setActiveChapter] = useState<number | null>(null)
  const [completedChapters, setCompletedChapters] = useState<Set<number>>(() => loadCompletedChapters())

  // Session batch
  const [sessionWords, setSessionWords] = useState<BankWordRef[]>([])
  const [categoryName, setCategoryName] = useState('')
  const [phase, setPhase] = useState<LearnPhase>('learn1')
  const [queue, setQueue] = useState<BankWordRef[]>([])
  const [cardIdx, setCardIdx] = useState(0)
  const [learn1Marks, setLearn1Marks] = useState<Map<BankLearnedKey, boolean>>(() => new Map())
  const [learn2Marks, setLearn2Marks] = useState<Map<BankLearnedKey, boolean>>(() => new Map())
  const [filter1Marks, setFilter1Marks] = useState<Map<BankLearnedKey, boolean>>(() => new Map())
  const [filter2Marks, setFilter2Marks] = useState<Map<BankLearnedKey, boolean>>(() => new Map())
  const [knownWords, setKnownWords] = useState<BankWordRef[]>([])
  const [unknownWords, setUnknownWords] = useState<BankWordRef[]>([])
  const [learn2QueueCache, setLearn2QueueCache] = useState<BankWordRef[]>([])

  // Test phase
  const [testSteps, setTestSteps] = useState<BankRoundStep[]>([])
  const [stepIdx, setStepIdx] = useState(0)
  const [roundCorrect, setRoundCorrect] = useState(0)
  const [streak, setStreak] = useState(0)
  const [fx, setFx] = useState<{ kind: 'correct' | 'wrong'; key: number } | null>(null)
  const fxKeyRef = useRef(0)
  const flashFx = (kind: 'correct' | 'wrong') => {
    fxKeyRef.current++
    setFx({ kind, key: fxKeyRef.current })
  }
  const [roundNewLearned, setRoundNewLearned] = useState<BankLearnedKey[]>([])
  const [finished, setFinished] = useState(false)
  /** 首页复习池筛选（全部到期/上周学过/全部学过）；会话模式用于完成页「下一批」。 */
  const [reviewMode, setReviewMode] = useState<ReviewPoolMode>('due')
  const [reviewSessionMode, setReviewSessionMode] = useState<ReviewPoolMode | null>(null)
  const [pickedLearned, setPickedLearned] = useState<Set<BankLearnedKey>>(() => new Set())
  const [confirmClearLearned, setConfirmClearLearned] = useState(false)

  /** COM-34 / t180: test-failed keys, hydrated from localStorage so refresh cannot write them back as 学过. */
  const testFailedRef = useRef<Set<BankLearnedKey>>(loadBankTestFailed())
  /** 本轮已安排过错题重试的词：每词每轮最多重试一次，答错先重试、再错才记不会。 */
  const retriedRef = useRef<Set<BankLearnedKey>>(new Set())

  /** COM-40: 章节线路图——每章 20 词，复合词靠后，学过的词按冷静期动态插入后续章节重温。 */
  const chapters = useMemo(() => bankPathFromCategories(BANK), [BANK])

  const plans = useMemo<BankPathChapterPlan[]>(() => {
    if (bankStatus !== 'ready' || chapters.length === 0) return []
    return planBankPathChapters({
      chapters,
      learned,
      review: loadBankPathReview(),
      today: dayKey(),
      completedChapters,
    }).plans
  }, [bankStatus, chapters, learned, completedChapters])

  /** 跨章复习池三模式（不限量），供顶部复习区筛选与切批。 */
  const reviewPools = useMemo(() => {
    if (bankStatus !== 'ready' || chapters.length === 0) {
      return { due: [], lastWeek: [], all: [] } as Record<ReviewPoolMode, BankWordRef[]>
    }
    const base = { chapters, learned, review: loadBankPathReview(), today: dayKey() }
    return {
      due: reviewPoolWords({ ...base, mode: 'due', limit: Number.MAX_SAFE_INTEGER }),
      lastWeek: reviewPoolWords({ ...base, mode: 'lastWeek' }),
      all: reviewPoolWords({ ...base, mode: 'all' }),
    }
  }, [bankStatus, chapters, learned])

  /** 间隔保持率（作答事件统计）：间隔 ≥20 小时的再答正确率，样本够了才展示。 */
  const retention = useMemo(() => retentionStats(loadAnswerEvents()), [learned])

  /** 已达掌握标准（分项正确率 + 记忆保持率）的词数：这些词已退出出题池。 */
  const graduatedCount = useMemo(
    () => graduatedHeads(loadWordSkillStats(), loadBankPathReview()).size,
    [learned],
  )

  /** 词库稳定性中位数：优先真实 stabS，无则用阶梯档位折算（稳固档按 90 天）。 */
  const stabilityStats = useMemo(() => {
    const review = loadBankPathReview()
    const values: number[] = []
    for (const key of Object.keys(review.learnedDay)) {
      const s = review.stabS?.[key]
      if (s !== undefined) values.push(s)
      else {
        const st = review.stage?.[key]
        if (st !== undefined) values.push(st >= BANK_REVIEW_STABLE_STAGE ? 90 : BANK_REVIEW_INTERVALS_DAYS[st])
      }
    }
    return { median: medianOf(values), count: values.length }
  }, [learned])

  /** 构词拆分词典（全词库词形/释义/动词词干），供学习卡词素标注。 */
  const wordMaps = useMemo(
    () => buildWordMaps(BANK.flatMap((c) => c.entries.map((e) => ({ categoryId: c.id, german: e.german, zh: e.zh })))),
    [BANK],
  )

  /** 同一中文义的其他德语说法（如「想要」→ möchten/wollen）：遮挡轮打对同义词也算绑定成功 */
  const synonymsByZh = useMemo(() => {
    const m = new Map<string, string[]>()
    for (const c of BANK) {
      for (const e of c.entries) {
        const bare = stripBankArticle(e.german)
        if (!bare) continue
        const arr = m.get(e.zh) ?? []
        if (!arr.includes(bare)) arr.push(bare)
        m.set(e.zh, arr)
      }
    }
    return m
  }, [BANK])

  // 冷静期迁移 + 分配变化时持久化 review 状态。
  useEffect(() => {
    if (bankStatus !== 'ready' || chapters.length === 0) return
    ensureReviewMigration([...learned], dayKey())
    const planned = planBankPathChapters({
      chapters,
      learned,
      review: loadBankPathReview(),
      today: dayKey(),
      completedChapters,
    })
    saveBankPathReview(planned.review)
  }, [bankStatus, chapters, learned, completedChapters])

  const refreshLearned = () => setLearned(loadBankLearned())

  const resetSessionFlags = () => {
    retriedRef.current = new Set()
    setReviewSessionMode(null)
    setCardIdx(0)
    setLearn1Marks(new Map())
    setLearn2Marks(new Map())
    setFilter1Marks(new Map())
    setFilter2Marks(new Map())
    setKnownWords([])
    setUnknownWords([])
    setTestSteps([])
    setStepIdx(0)
    setRoundCorrect(0)
    setStreak(0)
    setFx(null)
    setRoundNewLearned([])
    setFinished(false)
  }

  const startChapterSession = (n: number) => {
    const plan = plans.find((p) => p.chapter === n)
    if (!plan) return
    // 已完成章节：重温只放新词；未完成章节：新词 + 到期重温词。
    const words = completedChapters.has(n) ? plan.newWords : plan.sessionWords
    if (words.length === 0) return
    setActiveChapter(n)
    setSessionWords(words)
    setCategoryName(`第 ${n} 章`)
    setLearn2QueueCache(shuffledLearnQueue(words))
    resetSessionFlags()
    // 先给本章概览（按性别/词性分组），确认后再开始学习
    setView('overview')
  }

  const startChapterLearning = () => {
    if (sessionWords.length === 0) return
    setPhase('learn1')
    setQueue(orderedLearnQueue(sessionWords))
    setView('learn')
  }

  /** 跨章复习：只测不学组测试；全部学过模式打乱抽批，答错走错题重试。excludeKeys 供连续批次去重。 */
  const startReviewSession = (mode: ReviewPoolMode = reviewMode, excludeKeys?: ReadonlySet<string>) => {
    let pool = reviewPools[mode] ?? []
    if (excludeKeys) pool = pool.filter((w) => !excludeKeys.has(w.key))
    if (mode === 'all') pool = shuffledLearnQueue(pool)
    const words = pool.slice(0, 20)
    if (words.length === 0) return
    setActiveChapter(null)
    setSessionWords(words)
    setCategoryName(mode === 'due' ? '到期复习' : mode === 'lastWeek' ? '上周学过复习' : '全部学过抽测')
    resetSessionFlags()
    setReviewSessionMode(mode)
    testFailedRef.current = clearTestFailedForWords(words)
    const steps = buildTestStepsForWords(words)
    if (steps.length === 0) return
    setTestSteps(steps)
    setStepIdx(0)
    setRoundCorrect(0)
    setRoundNewLearned([])
    setFinished(false)
    setPhase('test')
    setView('test')
  }

  const play = (text: string, rate?: number) => {
    unlockMobileSpeech()
    primeMobileTtsAudio()
    void speak(text, rate)
  }

  const markAndAdvance = (known: boolean) => {
    const word = queue[cardIdx]
    if (!word) return

    const bump = (
      setter: typeof setLearn1Marks,
      current: Map<BankLearnedKey, boolean>,
    ): Map<BankLearnedKey, boolean> => {
      const n = new Map(current)
      n.set(word.key, known)
      setter(n)
      return n
    }

    let nextLearn1 = learn1Marks
    let nextLearn2 = learn2Marks
    let nextF1 = filter1Marks
    let nextF2 = filter2Marks

    if (phase === 'learn1') nextLearn1 = bump(setLearn1Marks, learn1Marks)
    else if (phase === 'learn2') nextLearn2 = bump(setLearn2Marks, learn2Marks)
    else if (phase === 'filter1') nextF1 = bump(setFilter1Marks, filter1Marks)
    else if (phase === 'filter2') nextF2 = bump(setFilter2Marks, filter2Marks)

    if (cardIdx + 1 < queue.length) {
      setCardIdx((i) => i + 1)
      return
    }

    if (phase === 'learn1') {
      setPhase('learn2')
      setQueue(learn2QueueCache)
      setCardIdx(0)
      return
    }

    if (phase === 'learn2') {
      const merged = mergeLearnMarks(nextLearn1, nextLearn2, sessionWords.map((w) => w.key))
      const weak = weakQueueFromMarks(sessionWords, merged)
      const next = nextPhaseAfterLearnMarks('learn2', weak)
      if (next === 'test') {
        beginTestsAfterLearning(merged, new Map(), new Map())
        return
      }
      setPhase('filter1')
      setQueue(weak)
      setCardIdx(0)
      return
    }

    if (phase === 'filter1') {
      const merged = mergeLearnMarks(nextLearn1, nextLearn2, sessionWords.map((w) => w.key))
      const originallyWeak = sessionWords.filter((w) => merged.get(w.key) !== true)
      const stillWeak = weakQueueFromMarks(originallyWeak, nextF1)
      const next = nextPhaseAfterLearnMarks('filter1', stillWeak)
      if (next === 'test') {
        beginTestsAfterLearning(merged, nextF1, new Map())
        return
      }
      setPhase('filter2')
      setQueue(shuffledFilterQueue(stillWeak))
      setCardIdx(0)
      return
    }

    if (phase === 'filter2') {
      const merged = mergeLearnMarks(nextLearn1, nextLearn2, sessionWords.map((w) => w.key))
      beginTestsAfterLearning(merged, nextF1, nextF2)
    }
  }

  /**
   * t180: after the four learning passes, go straight into rotating tests for the
   * whole session batch. Do NOT write 学过 here. Clear persisted test-failed for
   * this batch so a fresh learning cycle can earn 学过 again in the upcoming tests.
   */
  const beginTestsAfterLearning = (
    learnMarks: Map<BankLearnedKey, boolean>,
    f1: Map<BankLearnedKey, boolean>,
    f2: Map<BankLearnedKey, boolean>,
  ) => {
    const { known, unknown } = partitionAfterFilters(sessionWords, learnMarks, f1, f2)
    setKnownWords(known)
    setUnknownWords(unknown)
    const cleared = clearTestFailedForWords(sessionWords)
    testFailedRef.current = cleared
    retriedRef.current = new Set()
    const pool = sessionWords
    if (pool.length === 0) return
    // COM-37: reinforce still-unknown words with letter/word gaps, then rotating tests.
    const steps = buildPostLearnSteps(pool, unknown)
    if (steps.length === 0) return
    setTestSteps(steps)
    setStepIdx(0)
    setRoundCorrect(0)
    setRoundNewLearned([])
    setFinished(false)
    setPhase('test')
    setView('test')
  }

  const onStepCorrect = (step: BankRoundStep, quality: AnswerQuality = 'fluent', grade = 3) => {
    recordStudy(1)
    flashFx('correct')
    setStreak((n) => n + 1)
    setRoundCorrect((n) => n + 1)
    const keys = keysToMarkLearnedOnCorrect(step, testFailedRef.current)
    if (keys.length) {
      const before = loadBankLearned()
      const fresh = keys.filter((k) => !before.has(k))
      const next = markBankLearned(keys)
      for (const k of keys) {
        // COM-40: 同一德语词可能以别名分类键被记为学过，标记时带上全部别名键。
        // 吃力答对不进档、次日再测（quality=effortful），流利才推进阶梯。
        // 到期重温词本轮已错过一次又答对：刚看过答案，不升档（仍记为学过）。
        const w = step.kind === 'match' ? undefined : step.word
        const wasRetried =
          !!w && retriedRef.current.has(w.key) && Boolean((w as BankWordRef & { review?: boolean }).review)
        markPathWordLearned(k, dayKey(), undefined, expandBankPathLearnedKeys(k, chapters), quality === 'effortful' || wasRetried ? 'effortful' : 'fluent', schedulerModel, grade)
      }
      setLearned(next)
      if (fresh.length) setRoundNewLearned((prev) => [...new Set([...prev, ...fresh])])
    }
  }

  /** COM-34: 连线整组完成——连错过的按测试不会处理，没连错的标学过。 */
  const handleMatchComplete = (step: BankMatchStep, mismatchedGermans: string[]) => {
    recordStudy(1)
    if (mismatchedGermans.length === 0) {
      flashFx('correct')
      setStreak((n) => n + 1)
    }
    setRoundCorrect((n) => n + 1)
    const { clean, mismatched } = splitMatchWords(step, mismatchedGermans)
    for (const w of mismatched) testFailedRef.current.add(w.key)
    if (mismatched.length) {
      addBankTestFailed(mismatched.map((w) => w.key))
      // COM-40: 连错要连别名键一起从已学过移除，并清掉别名的冷静期。
      unmarkBankLearned(mismatched.flatMap((w) => expandBankPathLearnedKeys(w.key, chapters)))
      for (const w of mismatched) {
        markPathWordFailed(w.key, undefined, expandBankPathLearnedKeys(w.key, chapters))
      }
    }
    const cleanKeys = clean.map((w) => w.key).filter((k) => !testFailedRef.current.has(k))
    const before = loadBankLearned()
    const fresh = cleanKeys.filter((k) => !before.has(k))
    if (cleanKeys.length) {
      markBankLearned(cleanKeys)
      for (const w of clean) {
        if (testFailedRef.current.has(w.key)) continue
        // 连线两列都可见，只是识别证据：到期重温词不靠连线升档，等后面的产出题判定。
        if ((w as BankWordRef & { review?: boolean }).review) continue
        markPathWordLearned(w.key, dayKey(), undefined, expandBankPathLearnedKeys(w.key, chapters))
      }
    }
    setLearned(loadBankLearned())
    const mismatchedKeys = new Set(mismatched.map((w) => w.key))
    setKnownWords((prev) => prev.filter((k) => !mismatchedKeys.has(k.key)))
    setUnknownWords((prev) => {
      const existing = new Set(prev.map((k) => k.key))
      const toAdd = mismatched.filter((w) => !existing.has(w.key))
      return toAdd.length ? [...prev, ...toAdd] : prev
    })
    setRoundNewLearned((prev) => {
      const filtered = prev.filter((k) => !mismatchedKeys.has(k))
      return fresh.length ? [...new Set([...filtered, ...fresh])] : filtered
    })
  }

  /**
   * COM-34: 记为「测试中不会」——移出已保存学过集合，加入本轮失败集，
   * 从学会了移到还不会，并从本轮新学过列表移除。
   */
  const recordTestUnknownBatch = (words: BankWordRef[]) => {
    if (words.length === 0) return
    for (const w of words) testFailedRef.current.add(w.key)
    addBankTestFailed(words.map((w) => w.key))
    // COM-40: 别名键下学过的同一词也要从已学过移除，并清掉别名的冷静期，
    // 否则 learnedDay 残留会跳过立即重试。
    const next = unmarkBankLearned(words.flatMap((w) => expandBankPathLearnedKeys(w.key, chapters)))
    for (const w of words) {
      markPathWordFailed(w.key, undefined, expandBankPathLearnedKeys(w.key, chapters))
    }
    setLearned(next)
    const keys = new Set(words.map((w) => w.key))
    setKnownWords((prev) => prev.filter((k) => !keys.has(k.key)))
    setUnknownWords((prev) => {
      const existing = new Set(prev.map((k) => k.key))
      const toAdd = words.filter((w) => !existing.has(w.key))
      return toAdd.length ? [...prev, ...toAdd] : prev
    })
    setRoundNewLearned((prev) => prev.filter((k) => !keys.has(k)))
  }

  const advanceTest = (steps: BankRoundStep[] = testSteps) => {
    if (stepIdx + 1 >= steps.length) {
      if (activeChapter != null) {
        markChapterCompleted(activeChapter)
        setCompletedChapters(loadCompletedChapters())
      }
      setFinished(true)
      refreshLearned()
      return
    }
    setStepIdx((i) => i + 1)
  }

  /**
   * 测试里点「这个不会，记录」：本轮 学会 → 不会；不标学过，并写入持久化失败集。
   */
  const recordTestDontKnow = (step: BankRoundStep) => {
    if (step.kind === 'match') return
    recordTestUnknownBatch([step.word])
  }

  const learnedEntries = useMemo(() => {
    const out: BankWordRef[] = []
    for (const cat of BANK) {
      for (const e of cat.entries) {
        const key = bankLearnedKey(cat.id, e.german)
        if (learned.has(key)) {
          out.push({
            key,
            categoryId: cat.id,
            german: e.german,
            zh: e.zh,
            example: e.example,
          })
        }
      }
    }
    return out
  }, [learned])

  const addPickedToHeadlist = () => {
    const seeds: NewEntrySeed[] = learnedEntries
      .filter((w) => pickedLearned.has(w.key))
      .map((w) => ({
        german: w.german,
        zh: w.zh,
        example: w.example,
        tags: [w.categoryId, 'bank-learned'],
      }))
    if (!seeds.length) return
    const id = createList(`Headlist · 已学词库 · ${new Date().toLocaleDateString('zh-CN')}`, seeds)
    setPickedLearned(new Set())
    nav(`/write/${id}`)
  }

  const addRoundLearnedToHeadlist = () => {
    if (roundNewLearned.length === 0) return
    const byKey = new Map(sessionWords.map((w) => [w.key, w]))
    const seeds: NewEntrySeed[] = roundNewLearned
      .map((k) => byKey.get(k))
      .filter((w): w is BankWordRef => Boolean(w))
      .map((w) => ({
        german: w.german,
        zh: w.zh,
        example: w.example,
        tags: [w.categoryId, 'bank-learned'],
      }))
    if (!seeds.length) return
    const id = createList(`Headlist · ${categoryName}`, seeds, undefined)
    nav(`/write/${id}`)
  }

  if (view === 'learned') {
    return (
      <div className="mx-auto w-full max-w-lg space-y-4 px-4 pb-8">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold tracking-tight">已学过的单词</h2>
          <button type="button" className="btn btn-ghost h-9" onClick={() => setView('home')}>
            返回
          </button>
        </div>
        <p className="text-sm text-zinc-500">勾选后可建成 Headlist 开始抄写冷却。</p>
        {learnedEntries.length === 0 ? (
          <div className="card p-5 text-center text-sm text-zinc-500">还没有学过的词。先从线路图里打开一章学一轮吧。</div>
        ) : (
          <>
            <div className="flex gap-2">
              <button
                type="button"
                className="btn btn-ghost flex-1"
                onClick={() => setPickedLearned(new Set(learnedEntries.map((w) => w.key)))}
              >
                全选
              </button>
              <button
                type="button"
                className="btn btn-ghost flex-1"
                onClick={() => setConfirmClearLearned(true)}
              >
                清空
              </button>
            </div>
            <ul className="space-y-2">
              {learnedEntries.map((w) => {
                const on = pickedLearned.has(w.key)
                return (
                  <li key={w.key}>
                    <button
                      type="button"
                      className={`card flex w-full items-center gap-3 p-3 text-left ${on ? 'border-[#58cc02]/60 bg-duo-soft' : ''}`}
                      onClick={() => {
                        setPickedLearned((prev) => {
                          const next = new Set(prev)
                          if (next.has(w.key)) next.delete(w.key)
                          else next.add(w.key)
                          return next
                        })
                      }}
                    >
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${
                          on ? 'border-[#58cc02] bg-[#58cc02] text-white' : 'border-zinc-300'
                        }`}
                        aria-hidden
                      >
                        {on ? <Check size={14} /> : null}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold" lang="de">
                          {w.german}
                        </span>
                        <span className="block text-sm text-zinc-500">{w.zh}</span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
            <button
              type="button"
              className="btn btn-gold w-full min-h-12"
              disabled={pickedLearned.size === 0}
              onClick={addPickedToHeadlist}
            >
              <PlusCircle size={16} /> 将已选 {pickedLearned.size} 词加入 Headlist
            </button>
          </>
        )}
        <Modal
          open={confirmClearLearned}
          title="清空已学过的单词？"
          onClose={() => setConfirmClearLearned(false)}
          footer={
            <>
              <button
                type="button"
                className="btn btn-ghost h-9"
                onClick={() => setConfirmClearLearned(false)}
              >
                取消
              </button>
              <button
                type="button"
                className="btn btn-danger h-9"
                onClick={() => {
                  saveBankLearned([])
                  clearBankPathReview()
                  setLearned(new Set())
                  setPickedLearned(new Set())
                  setCompletedChapters(new Set())
                  setConfirmClearLearned(false)
                }}
              >
                确认清空
              </button>
            </>
          }
        >
          只会清掉背单词里的「已学过」记录，不会删除 Headlist、课程进度或其他学习数据。
        </Modal>
      </div>
    )
  }

  if (view === 'overview') {
    const groups = groupForOverview(
      sessionWords.map((w) => ({
        german: w.german,
        zh: w.zh,
        review: Boolean((w as BankWordRef & { review?: boolean }).review),
      })),
      wordMaps,
    )
    return (
      <div className="mx-auto w-full max-w-lg px-4 pb-8">
        <div className="mb-3 flex items-center justify-between gap-2">
          <button type="button" className="btn btn-ghost h-9" onClick={() => setView('home')}>
            <X size={15} /> 返回
          </button>
          <span className="text-sm font-semibold text-zinc-500">
            {categoryName} · {sessionWords.length} 词
          </span>
        </div>
        <div className="card p-5">
          <h2 className="text-lg font-extrabold tracking-tight">本章单词概览</h2>
          <p className="mt-1 text-sm text-zinc-500">
            按冠词性别和词性分组。先扫一眼整体，再进入正序学习；名词记住性别和词一起记。
          </p>
          <div className="mt-4 space-y-4">
            {groups.map((g) => (
              <section key={g.id}>
                <p className="text-xs font-bold uppercase tracking-wide text-duo">
                  {g.title} · {g.items.length}
                </p>
                <ul className="mt-1.5 space-y-1">
                  {g.items.map((it) => (
                    <li
                      key={it.german}
                      className="flex items-baseline justify-between gap-3 rounded-lg px-2 py-1 odd:bg-zinc-50 dark:odd:bg-white/5"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <button
                          type="button"
                          className="shrink-0 rounded-md p-1 text-zinc-400 transition hover:text-duo"
                          aria-label={`朗读 ${it.german}`}
                          title="朗读"
                          onClick={() => play(it.german)}
                        >
                          <Volume2 size={14} />
                        </button>
                        <span className="truncate font-semibold" lang="de">
                          {it.german}
                        </span>
                      </span>
                      <span className="min-w-0 shrink-0 truncate text-right text-xs text-zinc-500 dark:text-zinc-400">
                        {it.zh}
                        {it.review ? ' · 重温' : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <button type="button" className="btn btn-gold mt-6 min-h-12 w-full" onClick={startChapterLearning}>
            开始学习本章
          </button>
        </div>
      </div>
    )
  }

  if (view === 'learn' && queue[cardIdx]) {
    const word = queue[cardIdx]
    return (
      <div className="mx-auto w-full max-w-lg px-4 pb-8">
        <div className="mb-3 flex items-center justify-between gap-2">
          <button
            type="button"
            className="btn btn-ghost h-9"
            onClick={() => {
              setView('home')
              setSessionWords([])
            }}
          >
            <X size={15} /> 退出
          </button>
          <span className="text-sm font-semibold text-zinc-500">
            {phaseChip(phase)} · {cardIdx + 1}/{queue.length}
          </span>
        </div>
        <LearnCard
          key={`${phase}:${cardIdx}:${word.key}`}
          cardKey={`${phase}:${cardIdx}:${word.key}`}
          word={word}
          phaseLabel={phaseChip(phase)}
          progressLabel={`${cardIdx + 1} / ${queue.length} · ${categoryName}`}
          play={play}
          recall={phase !== 'learn1'}
          wordMaps={wordMaps}
          synonyms={(synonymsByZh.get(word.zh) ?? []).filter((s) => s !== stripBankArticle(word.german))}
          onKnown={() => markAndAdvance(true)}
          onUnknown={() => markAndAdvance(false)}
        />
      </div>
    )
  }

  if (view === 'test' && testSteps.length > 0) {
    if (finished) {
      const sessionKeySet = new Set(sessionWords.map((w) => w.key))
      const remainingReview = reviewSessionMode
        ? reviewPools[reviewSessionMode].filter((w) => !sessionKeySet.has(w.key))
        : []
      return (
        <div className="mx-auto flex w-full max-w-lg flex-col items-center px-4 pb-10 pt-6 text-center">
          <div className="card w-full p-6">
            <Library className="mx-auto mb-3 text-duo" size={28} />
            <h2 className="text-xl font-extrabold">测试练完了</h2>
            <p className="mt-2 text-sm text-zinc-500">
              做对 {roundCorrect} 题 · 本轮新学过 {roundNewLearned.length} 个词
            </p>
            <div className="mt-6 space-y-2">
              {reviewSessionMode && remainingReview.length > 0 ? (
                <button
                  type="button"
                  className="btn btn-gold w-full min-h-12"
                  onClick={() => startReviewSession(reviewSessionMode, sessionKeySet)}
                >
                  下一批 · 还剩 {remainingReview.length} 词
                </button>
              ) : null}
              {reviewSessionMode && remainingReview.length === 0 ? (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">这个池子已经测完啦</p>
              ) : null}
              {activeChapter != null && plans.some((p) => p.chapter === activeChapter + 1) ? (
                <button
                  type="button"
                  className="btn btn-gold w-full min-h-12"
                  onClick={() => startChapterSession(activeChapter + 1)}
                >
                  下一章
                </button>
              ) : null}
              {roundNewLearned.length > 0 ? (
                <button type="button" className="btn btn-ghost w-full min-h-12" onClick={addRoundLearnedToHeadlist}>
                  <PlusCircle size={16} /> 将本轮学过的加入 Headlist
                </button>
              ) : null}
              <button
                type="button"
                className="btn btn-ghost w-full min-h-12"
                onClick={() => {
                  setView('learned')
                  refreshLearned()
                }}
              >
                查看已学
              </button>
              <button
                type="button"
                className="btn btn-ghost w-full"
                onClick={() => {
                  setView('home')
                  setSessionWords([])
                }}
              >
                回到线路图
              </button>
            </div>
          </div>
        </div>
      )
    }

    const step = testSteps[stepIdx]
    const pct = Math.min(100, Math.round(((stepIdx + 1) / Math.max(1, testSteps.length)) * 100))
    return (
      <div className="mx-auto w-full max-w-lg px-4 pb-8">
        {fx ? <div key={fx.key} className={`fx-overlay fx-${fx.kind}`} aria-hidden="true" /> : null}
        <div className="mb-3 flex items-center justify-between gap-2">
          <button
            type="button"
            className="btn btn-ghost h-9"
            onClick={() => {
              setView('home')
              setSessionWords([])
              setFinished(false)
            }}
          >
            <X size={15} /> 退出测试
          </button>
          <span className="text-sm font-semibold text-zinc-500">
            {step.kind === 'letter-gap' ? '强化' : phaseChip('test')} · {categoryName}
          </span>
        </div>
        <div className="mb-3">
          <div
            className="relative h-3 overflow-hidden rounded-full bg-zinc-200 dark:bg-white/10"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={testSteps.length}
            aria-valuenow={stepIdx + 1}
            aria-valuetext={`第 ${stepIdx + 1} 题，共 ${testSteps.length} 题`}
          >
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${pct}%`,
                background:
                  streak >= 5
                    ? 'linear-gradient(90deg,#58cc02,#f59e0b)'
                    : streak >= 3
                      ? 'linear-gradient(90deg,#8ee000,#58cc02)'
                      : '#58cc02',
                boxShadow: streak >= 3 ? '0 0 8px rgba(88,204,2,0.65)' : undefined,
              }}
            />
          </div>
          <div className="mt-1 flex items-center justify-between gap-2 text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
            {streak >= 3 ? (
              <span key={`streak-${streak}`} role="status" className="fx-streak-pill inline-flex items-center gap-1 font-bold text-[#58cc02]">
                <Flame size={13} /> 连对 x{streak} · {streakCheer(streak)}
              </span>
            ) : (
              <span>加油，稳住节奏</span>
            )}
            <span>
              {stepIdx + 1} / {testSteps.length} · {pct}%
            </span>
          </div>
        </div>
        <BankRoundStepView
          step={step}
          play={play}
          schedulerModel={schedulerModel}
          onCorrect={(quality, grade) => {
            onStepCorrect(step, quality, grade)
            advanceTest()
          }}
          onWrong={() => {
            flashFx('wrong')
            setStreak(0)
          }}
          onWrongContinue={() => {
            if (step.kind === 'match') {
              advanceTest()
              return
            }
            const word = step.word
            // 错题先重试：换题型插到 3 题之后再测一次，对了不算不会；再错才记录。
            if (!retriedRef.current.has(word.key) && step.kind !== 'letter-gap') {
              retriedRef.current.add(word.key)
              const retry = buildSingleRetryStep(word, sessionWords, step.kind)
              const at = Math.min(stepIdx + 4, testSteps.length)
              const nextSteps = [...testSteps.slice(0, at), retry, ...testSteps.slice(at)]
              setTestSteps(nextSteps)
              advanceTest(nextSteps)
              return
            }
            recordTestUnknownBatch([word])
            advanceTest()
          }}
          onMatchComplete={(_ok, mismatchedGermans) => {
            if (step.kind === 'match') handleMatchComplete(step, mismatchedGermans)
            advanceTest()
          }}
          onMatchMismatch={(german) => {
            if (step.kind !== 'match') return
            flashFx('wrong')
            setStreak(0)
            const word = step.words.find((w) => w.german === german)
            if (word) recordTestUnknownBatch([word])
          }}
          onDontKnow={() => {
            flashFx('wrong')
            setStreak(0)
            recordTestDontKnow(step)
            advanceTest()
          }}
        />
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-lg space-y-4 px-4 pb-8">
      <div className="card space-y-3 p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-duo-soft text-duo">
            <BookA size={22} aria-hidden />
          </div>
          <div>
            <h2 className="text-lg font-extrabold tracking-tight">背单词</h2>
            <p className="mt-1 text-sm leading-relaxed text-zinc-500">
              正序、乱序学一轮，不会的再正序、乱序；仍不会的先补缺强化，再补词、连线、翻译、听写（听音拼词+选意思）轮番练。测试答对才标成学过，答对后按 1/3/7/14/30 天阶梯到期重温，答错先换题型再测一次；测试不会会从已学过拿掉。也能挑进 Headlist。
            </p>
          </div>
        </div>
        <button type="button" className="btn btn-ghost w-full min-h-11" onClick={() => setView('learned')}>
          已学过 {learned.size} 词 · 管理 / 加入 Headlist
        </button>
        {bankStatus === 'ready' && learned.size > 0 ? (
          <div className="space-y-2">
            <p className="text-sm font-semibold">
              复习 · 到期未复习 {reviewPools.due.length} 词
              {reviewPools.due.length > 0 ? '（最逾期的先测）' : ''}
            </p>
            <div className="flex gap-2" role="tablist" aria-label="复习词池">
              {(
                [
                  ['due', `全部到期 · ${reviewPools.due.length}`],
                  ['lastWeek', `上周学过 · ${reviewPools.lastWeek.length}`],
                  ['all', `全部学过 · ${reviewPools.all.length}`],
                ] as const
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={reviewMode === m}
                  className={`flex-1 rounded-xl border px-2 py-2 text-xs transition ${
                    reviewMode === m
                      ? 'border-[#58cc02]/60 bg-duo-soft font-bold text-duo'
                      : 'border-zinc-200 text-zinc-500 dark:border-white/10 dark:text-zinc-400'
                  }`}
                  onClick={() => setReviewMode(m)}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn btn-gold w-full min-h-12"
              disabled={reviewPools[reviewMode].length === 0}
              onClick={() => startReviewSession(reviewMode)}
            >
              开始复习 · 本批 {Math.min(20, reviewPools[reviewMode].length)} 词
            </button>
            {retention.returning >= 10 ? (
              <p className="text-xs text-zinc-400">
                间隔再答正确率 {Math.round((retention.returningCorrect / retention.returning) * 100)}% ·
                吃力作答 {Math.round(retention.effortfulShare * 100)}%（样本 {retention.returning} 次）
              </p>
            ) : null}
            {graduatedCount > 0 ? (
              <p className="text-xs text-zinc-400">
                已达掌握标准不再出题 {graduatedCount} 个词（分项正确率 + 记忆保持率达标）
              </p>
            ) : null}
            <MemoryCurve medianS={stabilityStats.median} sampleCount={stabilityStats.count} />
          </div>
        ) : null}
      </div>

      {bankStatus === 'loading' ? (
        <p className="px-1 text-sm text-zinc-500">词库加载中…</p>
      ) : null}
      {bankStatus === 'error' ? (
        <p className="px-1 text-sm text-rose-600">{bankError}</p>
      ) : null}
      <BankVocabPath
        chapters={plans.map((p) => ({
          number: p.chapter,
          newCount: p.newWords.length,
          reviewCount: p.reviewWords.length,
        }))}
        completed={completedChapters}
        currentChapter={currentChapterNumber(chapters.length, completedChapters)}
        onSelectChapter={startChapterSession}
      />
    </div>
  )
}

const LEARN_HINT = '打对即下一词 · Enter 判断 · Alt+R 重播 · Alt+U 这个不会，记录'
const TEST_TYPED_HINT = '输入正确即下一词 · Enter 判断 · Alt+R 重播 · Alt+U 这个不会，记录'
const TEST_MC_HINT = '1–4 选答案 · 答错后 Enter 继续 · Alt+R 重播 · Alt+U 这个不会，记录'

function streakCheer(n: number): string {
  if (n >= 12) return '完美节奏'
  if (n >= 8) return '势如破竹'
  if (n >= 5) return '太棒了'
  return '继续保持'
}

function DesktopShortcutHint({ text }: { text: string }) {
  return (
    <p className="shortcut-hint mt-3 text-center text-[11px] text-zinc-400 dark:text-zinc-500" aria-hidden>
      {text}
    </p>
  )
}

function LearnCard({
  word,
  cardKey,
  phaseLabel: phaseLabelProp,
  progressLabel,
  play,
  recall = false,
  wordMaps,
  synonyms,
  onKnown,
  onUnknown,
}: {
  word: BankWordRef
  cardKey: string
  phaseLabel: string
  progressLabel: string
  play: (text: string, rate?: number) => void
  /** 构词拆分词典；缺省不显示拆分标注 */
  wordMaps?: WordMaps
  /** 同一中文义的其他德语说法（裸词形，不含冠词） */
  synonyms?: string[]
  /** 重复轮（乱序/不会轮）：遮挡词形，凭释义+发音先提取，想不出才揭晓；揭晓后打对仍记不会 */
  recall?: boolean
  onKnown: () => void
  onUnknown: () => void
}) {
  const [typed, setTyped] = useState('')
  const [mismatch, setMismatch] = useState(false)
  const [revealed, setRevealed] = useState(!recall)
  const [attempts, setAttempts] = useState(0)
  const [heard, setHeard] = useState(false)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const doneRef = useRef(false)
  // COM-40: 到期重温的词在卡片上标出「重温」。
  const isReview = Boolean((word as BankWordRef & { review?: boolean }).review)
  const phaseLabel = isReview ? `${phaseLabelProp} · 重温` : phaseLabelProp

  useEffect(() => {
    doneRef.current = false
    setTyped('')
    setMismatch(false)
    setRevealed(!recall)
    setAttempts(0)
    setHeard(false)
    // 遮挡轮不自动播发音：先走中文→词形提取，听音拼写留给听写步（靠发音答对不算绑定）
    if (!recall) play(word.german)
    if (shouldAutofocusDrillInput()) inputRef.current?.focus()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardKey])

  const finish = (known: boolean) => {
    if (doneRef.current) return
    doneRef.current = true
    if (known) {
      if (useStore.getState().settings.soundFx !== false) playCorrectSound(250)
      onKnown()
    } else onUnknown()
  }

  const matchesAnswer = (value: string) =>
    typedAnswerMatches(value, word.german) ||
    (synonyms ?? []).some((s) => typedAnswerMatches(value, s))
  /** 绑定成功条件：非遮挡轮照打即算；遮挡轮须未揭晓且未靠发音 */
  const knownOnCorrect = () => !recall || (!revealed && !heard)

  // Live match: only a full match advances; prefixes never count as wrong.
  // 遮挡轮只有揭晓前打对才算「认识」；揭晓后照打对仍记不会（进筛选轮再提取）。
  const onTypedChange = (value: string) => {
    if (doneRef.current) return
    setTyped(value)
    setMismatch(false)
    if (matchesAnswer(value)) finish(knownOnCorrect())
  }

  const revealForRetry = () => {
    setRevealed(true)
    setAttempts(0)
    setMismatch(false)
    inputRef.current?.focus()
  }

  const handleKey = (e: KeyboardEvent | ReactKeyboardEvent<HTMLInputElement>, inTextInput: boolean) => {
    const action = classifyDrillKey(e, { inTextInput, allowUnknown: true, allowMcDigits: false })
    if (action === 'replay') {
      e.preventDefault()
      if (recall && !revealed) setHeard(true)
      play(word.german)
      return
    }
    if (action === 'unknown') {
      e.preventDefault()
      if (recall && !revealed) revealForRetry()
      else finish(false)
      return
    }
    if (action === 'enter' && inTextInput) {
      const verdict = judgeTypedEnter({
        typed,
        answer: word.german,
        wrongShowing: false,
        isComposing: Boolean((e as { isComposing?: boolean }).isComposing || (e as KeyboardEvent).isComposing),
      })
      if (verdict === 'advance' || matchesAnswer(typed)) {
        e.preventDefault()
        finish(knownOnCorrect())
      } else if (verdict === 'wrong') {
        e.preventDefault()
        // Learn pass: do not mark 不认识 on first miss; let the learner retry.
        // 遮挡轮第二次错才揭晓原词，之后照打确认（仍记不会）。
        setMismatch(true)
        if (recall && !revealed) {
          const next = attempts + 1
          setAttempts(next)
          if (next >= 2) {
            setRevealed(true)
            setMismatch(false)
          }
        }
      }
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTextInputTarget(e.target)) return
      handleKey(e, false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardKey, typed, revealed, attempts, heard])

  return (
    <div className="card flex flex-col p-5">
      <p className="text-xs font-bold uppercase tracking-wide text-duo">{phaseLabel}</p>
      <p className="mt-1 text-sm text-zinc-500">{progressLabel}</p>
      {revealed ? (
        <>
          <p className="mt-4 text-3xl font-extrabold tracking-tight" lang="de">
            {word.german}
          </p>
          {wordMaps ? <WordBreakdown german={word.german} wordMaps={wordMaps} /> : null}
          {word.plural ? (
            <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-500">
              复数：<span lang="de">{word.plural}</span>
            </p>
          ) : null}
          {synonyms && synonyms.length > 0 ? (
            <p className="mt-1 text-center text-xs text-zinc-400 dark:text-zinc-500">
              中文「{word.zh}」也可以说：{synonyms.join('、')}
            </p>
          ) : null}
        </>
      ) : (
        <p className="mt-4 text-3xl font-extrabold tracking-widest text-zinc-300 dark:text-zinc-600" aria-label="词形遮挡">
          ？？？
        </p>
      )}
      <p className="mt-2 text-lg text-zinc-700 dark:text-zinc-200">{word.zh}</p>
      {!recall || revealed ? (
        <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-500">
          {recall ? '已显示原词，照着打一遍确认（本轮仍记为还没记住）' : '先看着读，再照着打一遍'}
        </p>
      ) : (
        <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-500">
          先凭中文想出德语词形，尽量别点听发音（靠发音写出不算绑定住）；错两次会显示原词。
        </p>
      )}
      {word.example && revealed ? (
        <p className="mt-3 rounded-xl bg-zinc-50 p-3 text-sm text-zinc-600 dark:bg-white/5 dark:text-zinc-300" lang="de">
          {word.example}
        </p>
      ) : null}
      <button
        type="button"
        className="btn btn-gold mt-5 min-h-12 w-full"
        onClick={() => {
          if (recall && !revealed) setHeard(true)
          play(word.german)
        }}
      >
        <Volume2 size={16} /> 听单词 <span className="shortcut-hint ml-1 rounded border border-white/40 px-1 text-[11px] font-normal">Alt+R</span>
      </button>
      <label className="mt-4 block text-sm font-semibold text-zinc-600 dark:text-zinc-300" htmlFor={`learn-type-${word.key}`}>
        {recall && !revealed ? '凭发音和释义，写出这个德语词' : '照着上面的德语打一遍'}
      </label>
      <input
        id={`learn-type-${word.key}`}
        ref={inputRef}
        className={`mt-2 w-full rounded-xl border bg-white px-3 py-3 text-lg outline-none focus:border-[#58cc02] dark:bg-zinc-900 ${
          mismatch ? 'border-red-400 dark:border-red-500/60' : 'border-zinc-200 dark:border-white/10'
        }`}
        lang="de"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        autoComplete="off"
        enterKeyHint="done"
        value={typed}
        onChange={(e) => onTypedChange(e.target.value)}
        onKeyDown={(e) => handleKey(e, true)}
        placeholder="打出这个德语词"
      />
      {mismatch ? (
        <p role="alert" className="mt-2 text-sm font-medium text-red-600 dark:text-red-300">
          {recall && !revealed
            ? '还没打对。再想一次发音和拼写；第二次错会显示原词。'
            : '还没对上。对照上面的德语再打一次；不会可以点「这个不会，记录」。'}
        </p>
      ) : null}
      <button
        type="button"
        className="btn btn-ghost mt-4 min-h-12 w-full"
        onClick={() => {
          if (recall && !revealed) revealForRetry()
          else finish(false)
        }}
      >
        {recall && !revealed ? '不会 · 显示原词' : '这个不会，记录'}
      </button>
      <DesktopShortcutHint text={LEARN_HINT} />
    </div>
  )
}


function BankRoundStepView({
  step,
  play,
  schedulerModel = 'ladder',
  onCorrect,
  onWrong,
  onWrongContinue,
  onMatchComplete,
  onMatchMismatch,
  onDontKnow,
}: {
  step: BankRoundStep
  play: (text: string, rate?: number) => void
  schedulerModel?: import('../lib/bank-scheduler').SchedulerModel
  /** quality 由作答耗时/重播/删改判定（流利/吃力），grade 决定阶梯/稳定性更新幅度 */
  onCorrect: (quality: AnswerQuality, grade: number) => void
  /** 答错瞬间通知父级：红闪 + 连对清零（补字母内部重试不触发） */
  onWrong?: () => void
  onWrongContinue: () => void
  onMatchComplete: (ok: boolean, mismatchedGermans: string[]) => void
  /** COM-34: 连线连错时立即记为本轮不会（不必等整组连完） */
  onMatchMismatch?: (german: string) => void
  /** 「这个不会，记录」：记为本轮不会并立即下一题 */
  onDontKnow: () => void
}) {
  const [status, setStatus] = useState<'idle' | 'correct' | 'wrong'>('idle')
  const [typed, setTyped] = useState('')
  const [chosen, setChosen] = useState<string | null>(null)
  const [shake, setShake] = useState(false)

  const stepKey =
    step.kind === 'match'
      ? `match:${step.pairs.map((p) => p.id).join('|')}`
      : step.kind === 'letter-gap'
        ? `${step.kind}:${step.word.key}:${step.gapIndex}`
        : `${step.kind}:${step.word.key}`

  const inputRef = useRef<HTMLInputElement | null>(null)
  const doneRef = useRef(false)
  // 作答计时：题面出现为起点；重播且未输入时重置起点（重播时长不算回忆时间）
  const startRef = useRef(performance.now())
  const firstKeyRef = useRef<number | null>(null)
  const replaysRef = useRef(0)
  const deletionsRef = useRef(0)
  const statusRef = useRef(status)
  statusRef.current = status

  // COM-35 follow-up: 在渲染期间（而非 useEffect 里）重置每题状态。
  // React「prop 变化时调整 state」模式：stepKey 变化时同步重置，React 会在
  // commit 前重新渲染，所以新题的输入框在提交的 DOM 里已是 enabled，
  // React 的 autoFocus 在挂载时聚焦成功（iOS Safari 也接受这种发生在
  // 用户手势调用栈内的同步 focus）。
  const [prevStepKey, setPrevStepKey] = useState(stepKey)
  if (prevStepKey !== stepKey) {
    setPrevStepKey(stepKey)
    setStatus('idle')
    setTyped('')
    setChosen(null)
    setShake(false)
    doneRef.current = false
    startRef.current = performance.now()
    firstKeyRef.current = null
    replaysRef.current = 0
    deletionsRef.current = 0
  }

  useEffect(() => {
    // COM-35: 补词/默写 在手机上也自动聚焦；其余题型保持原桌面端门控。
    // COM-37: letter-gap 同样自动聚焦，并朗读完整发音（界面只显示带缺口的 display）。
    if (step.kind === 'letter-gap') {
      play(step.speakText)
      window.setTimeout(() => inputRef.current?.focus(), 0)
    } else if (step.kind === 'cloze' || step.kind === 'dictation') {
      // 听写进入即播发音（界面不露词形与释义），单屏内同时拼写与选意思。
      if (step.kind === 'dictation' && step.optionsZh.length > 0) play(step.speakText)
      // 状态已在渲染期间重置，autoFocus 在挂载时同步聚焦；0ms 定时器仅作兜底。
      window.setTimeout(() => inputRef.current?.focus(), 0)
    } else if (step.kind !== 'match' && step.kind !== 'translate-mc' && shouldAutofocusDrillInput()) {
      inputRef.current?.focus()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepKey])

  const typedAnswer =
    step.kind === 'cloze' || step.kind === 'letter-gap'
      ? step.answer
      : step.kind === 'translate-write' || step.kind === 'dictation'
        ? step.answerDe
        : ''

  /** 记录本次作答事件并判定质量（连线无单一词、用时不计）。 */
  const recordAnswer = (correct: boolean): { quality: AnswerQuality; grade: number } => {
    if (step.kind === 'match') return { quality: 'fluent', grade: 3 }
    const now = performance.now()
    const latencyMs = Math.max(0, Math.round(now - startRef.current))
    const firstKeyMs = Math.max(0, Math.round((firstKeyRef.current ?? now) - startRef.current))
    const base = baselineFor(step.word.german, loadAnswerEvents())
    const quality = classifyAnswer({
      correct,
      latencyMs,
      firstKeyMs,
      replays: replaysRef.current,
      deletions: deletionsRef.current,
      baselineMs: base.latencyMs,
      firstKeyBaselineMs: base.firstKeyMs,
    })
    const grade = gradeForAnswer(quality, base.latencyMs > 0 ? latencyMs / base.latencyMs : 1)
    // shadow/stability：记录模型预测概率，事后用 shadowStats 验证误差
    let predR: number | undefined
    if (schedulerModel !== 'ladder') {
      const review = loadBankPathReview()
      const s = review.stabS?.[step.word.key] ?? priorStability(step.word.german, step.word.categoryId)
      const lastDay = review.stageDay?.[step.word.key] ?? review.learnedDay[step.word.key]
      const elapsed = lastDay
        ? Math.max(0, (Date.now() - new Date(`${lastDay}T00:00:00`).getTime()) / 86_400_000)
        : 0
      predR = Math.round(recallProbability(elapsed, s) * 1000) / 1000
    }
    appendAnswerEvent({
      key: step.word.key,
      kind: step.kind,
      correct,
      quality,
      latencyMs,
      firstKeyMs,
      replays: replaysRef.current,
      deletions: deletionsRef.current,
      at: Date.now(),
      predR,
    })
    return { quality, grade }
  }

  const succeed = () => {
    if (doneRef.current) return
    doneRef.current = true
    if (useStore.getState().settings.soundFx !== false) playCorrectSound(300)
    const { quality, grade } = recordAnswer(true)
    setStatus('correct')
    onCorrect(quality, grade)
  }

  const markWrong = () => {
    if (doneRef.current) return
    // COM-37: letter-gap wrong → red shake + retry; never reveal full German / never leave idle.
    if (step.kind === 'letter-gap') {
      setShake(true)
      window.setTimeout(() => setShake(false), 420)
      play(step.speakText, 1.35)
      return
    }
    recordAnswer(false)
    onWrong?.()
    // 错音延 650ms：先让正确答案的发音播完开头，再给否定音，避免叠音
    if (useStore.getState().settings.soundFx !== false) playWrongSound(650)
    setStatus('wrong')
    setShake(true)
    window.setTimeout(() => setShake(false), 420)
    if (step.kind === 'dictation') play(step.speakText, 1.35)
    else if (step.kind !== 'match') play(step.word.german, 1.35)
  }

  /** 听写单屏：拼写正确且选对意思才 succeed（标学过）；只完成一半时给出提示。 */
  const dictationSolved = (nextTyped: string, nextChosen: string | null) =>
    step.kind === 'dictation' &&
    typedAnswerMatches(nextTyped, step.answerDe) &&
    (step.optionsZh.length === 0 || nextChosen === step.answerZh)

  const onTypedChange = (value: string) => {
    if (doneRef.current || statusRef.current !== 'idle') return
    if (firstKeyRef.current == null && value.length > 0) firstKeyRef.current = performance.now()
    if (value.length < typed.length) deletionsRef.current += typed.length - value.length
    setTyped(value)
    if (step.kind === 'dictation') {
      if (dictationSolved(value, chosen)) succeed()
      // 拼对后失焦：数字键 1–4 才能直达意思选项（输入框聚焦时数字会被打进框里）
      else if (step.optionsZh.length > 0 && typedAnswerMatches(value, step.answerDe)) inputRef.current?.blur()
    } else if (typedAnswer && typedAnswerMatches(value, typedAnswer)) succeed()
  }

  const chooseMc = (zh: string) => {
    if (statusRef.current !== 'idle' || doneRef.current) return
    if (step.kind === 'translate-mc') {
      setChosen(zh)
      if (zh === step.answerZh) succeed()
      else markWrong()
    } else if (step.kind === 'dictation') {
      if (zh !== step.answerZh) {
        setChosen(zh)
        markWrong()
        return
      }
      setChosen(zh)
      if (dictationSolved(typed, zh)) succeed()
      // 先选了意思：把焦点还给拼写框，方便继续把词打完整
      else if (!typedAnswerMatches(typed, step.answerDe)) inputRef.current?.focus()
    }
  }

  const dontKnow = () => {
    if (doneRef.current) return
    doneRef.current = true
    recordAnswer(false)
    onDontKnow()
  }

  const countReplay = () => {
    replaysRef.current += 1
    // 未输入时重播：计时从这次重播后重新起算，不把听音频的时间算成回忆迟缓
    if (typed === '') {
      startRef.current = performance.now()
      firstKeyRef.current = null
    }
  }

  const replayAudio = () => {
    countReplay()
    if (step.kind === 'dictation' || step.kind === 'letter-gap') play(step.speakText)
    else if (step.kind !== 'match') play(step.word.german)
  }

  const handleKey = (e: KeyboardEvent, inTextInput: boolean) => {
    const action = classifyDrillKey(e, {
      inTextInput,
      allowUnknown: true,
      allowMcDigits: step.kind === 'translate-mc' || step.kind === 'dictation',
    })
    if (action === 'replay') {
      e.preventDefault()
      replayAudio()
      return
    }
    if (action === 'unknown') {
      e.preventDefault()
      dontKnow()
      return
    }
    if (action.startsWith('mc-') && (step.kind === 'translate-mc' || step.kind === 'dictation')) {
      const idx = Number(action.slice(3)) - 1
      const opt = step.optionsZh[idx]
      if (opt !== undefined) {
        e.preventDefault()
        chooseMc(opt)
      }
      return
    }
    if (action === 'enter') {
      if (statusRef.current === 'wrong') {
        e.preventDefault()
        onWrongContinue()
        return
      }
      if (!inTextInput || !typedAnswer) return
      const verdict = judgeTypedEnter({
        typed,
        answer: typedAnswer,
        wrongShowing: false,
        isComposing: e.isComposing,
      })
      if (verdict === 'advance') {
        e.preventDefault()
        if (step.kind === 'dictation') {
          if (dictationSolved(typed, chosen)) succeed()
          else if (step.optionsZh.length > 0) inputRef.current?.blur()
        } else succeed()
      } else if (verdict === 'wrong') {
        e.preventDefault()
        markWrong()
      }
    }
  }

  useEffect(() => {
    if (step.kind === 'match') return
    const onKey = (e: KeyboardEvent) => {
      if (isTextInputTarget(e.target)) return
      handleKey(e, false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepKey, typed, status, chosen])

  if (step.kind === 'match') {
    return (
      <InlineMatchStep
        pairs={step.pairs}
        play={play}
        onDone={(mismatched) => onMatchComplete(true, mismatched)}
        onMismatch={onMatchMismatch}
      />
    )
  }

  const title =
    step.kind === 'translate-mc'
      ? '翻译 · 选中文'
      : step.kind === 'translate-write'
        ? '翻译 · 写出德语'
        : step.kind === 'cloze'
          ? '补词'
          : step.kind === 'letter-gap'
            ? step.mode === 'letter'
              ? '强化 · 补字母'
              : '强化 · 补词'
            : '听写'

  return (
    <div className="card flex flex-col p-5">
      <p className="text-xs font-bold uppercase tracking-wide text-duo">{title}</p>

      {step.kind === 'translate-mc' && (
        <>
          <p className="mt-3 text-2xl font-extrabold" lang="de">
            {step.promptDe}
          </p>
          <button type="button" className="btn btn-gold mt-4 min-h-12 w-full" onClick={() => play(step.promptDe)}>
            <Volume2 size={16} /> 听单词 <span className="shortcut-hint ml-1 rounded border border-white/40 px-1 text-[11px] font-normal">Alt+R</span>
          </button>
          <div className={`mt-4 grid gap-2 ${shake ? 'course-answer-shake' : ''}`}>
            {step.optionsZh.map((zh) => {
              let cls = 'card w-full p-4 text-left text-base transition hover:border-[#58cc02]/60 disabled:opacity-60'
              if (status === 'correct' && zh === step.answerZh) cls += ' course-answer-correct'
              if (status === 'wrong' && chosen === zh) cls += ' course-answer-wrong'
              if (status === 'wrong' && zh === step.answerZh) cls += ' course-answer-correct'
              return (
                <button
                  key={zh}
                  type="button"
                  disabled={status !== 'idle'}
                  className={cls}
                  onClick={() => chooseMc(zh)}
                >
                  <span className="shortcut-hint mr-2 inline-block min-w-5 rounded border border-zinc-300 px-1 text-center text-xs text-zinc-400 dark:border-white/20">
                    {step.optionsZh.indexOf(zh) + 1}
                  </span>
                  {zh}
                </button>
              )
            })}
          </div>
        </>
      )}

      {step.kind === 'translate-write' && (
        <>
          <p className="mt-3 text-lg text-zinc-700 dark:text-zinc-200">{step.promptZh}</p>
          <input
            className={`mt-4 w-full rounded-xl border border-zinc-200 bg-white px-3 py-3 text-lg outline-none focus:border-[#58cc02] dark:border-white/10 dark:bg-zinc-900 ${
              status === 'correct' ? 'course-answer-correct' : status === 'wrong' ? 'course-answer-wrong' : ''
            } ${shake ? 'course-answer-shake' : ''}`}
            lang="de"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            ref={inputRef}
            value={typed}
            disabled={status !== 'idle'}
            autoComplete="off"
            enterKeyHint="done"
            onChange={(e) => onTypedChange(e.target.value)}
            onKeyDown={(e) => handleKey(e.nativeEvent, true)}
            placeholder="写出德语…"
          />
        </>
      )}

      {step.kind === 'letter-gap' && (
        <>
          <p className="mt-3 text-2xl font-extrabold tracking-wide" lang="de">
            {step.display}
          </p>
          <p className="mt-2 text-sm text-zinc-500">提示：{step.hint}</p>
          <button type="button" className="btn btn-gold mt-4 min-h-12 w-full" onClick={() => play(step.speakText)}>
            <Volume2 size={16} /> 听单词 <span className="shortcut-hint ml-1 rounded border border-white/40 px-1 text-[11px] font-normal">Alt+R</span>
          </button>
          <input
            key={stepKey}
            autoFocus
            className={`mt-4 w-full rounded-xl border border-zinc-200 bg-white px-3 py-3 text-lg outline-none focus:border-[#58cc02] dark:border-white/10 dark:bg-zinc-900 ${
              shake ? 'course-answer-wrong course-answer-shake' : ''
            }`}
            lang="de"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            ref={inputRef}
            value={typed}
            disabled={status !== 'idle'}
            autoComplete="off"
            enterKeyHint="done"
            onChange={(e) => onTypedChange(e.target.value)}
            onKeyDown={(e) => handleKey(e.nativeEvent, true)}
            placeholder="补上缺的部分…"
          />
        </>
      )}

      {step.kind === 'cloze' && (
        <>
          <p className="mt-3 text-lg font-medium" lang="de">
            {step.display}
          </p>
          <p className="mt-2 text-sm text-zinc-500">提示：{step.hint}</p>
          <input
            key={stepKey}
            autoFocus
            className={`mt-4 w-full rounded-xl border border-zinc-200 bg-white px-3 py-3 text-lg outline-none focus:border-[#58cc02] dark:border-white/10 dark:bg-zinc-900 ${
              status === 'correct' ? 'course-answer-correct' : status === 'wrong' ? 'course-answer-wrong' : ''
            } ${shake ? 'course-answer-shake' : ''}`}
            lang="de"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            ref={inputRef}
            value={typed}
            disabled={status !== 'idle'}
            autoComplete="off"
            enterKeyHint="done"
            onChange={(e) => onTypedChange(e.target.value)}
            onKeyDown={(e) => handleKey(e.nativeEvent, true)}
            placeholder="填入空缺…"
          />
        </>
      )}

      {step.kind === 'dictation' && (
        <>
          <p className="mt-3 text-base text-zinc-600 dark:text-zinc-300">
            听发音拼出单词{step.optionsZh.length > 0 ? '，再选出它的意思' : ''}
          </p>
          <button type="button" className="btn btn-gold mt-4 min-h-12 w-full" onClick={() => { countReplay(); play(step.speakText) }}>
            <Volume2 size={16} /> 听单词 <span className="shortcut-hint ml-1 rounded border border-white/40 px-1 text-[11px] font-normal">Alt+R</span>
          </button>
          <input
            key={stepKey}
            autoFocus
            className={`mt-4 w-full rounded-xl border border-zinc-200 bg-white px-3 py-3 text-lg outline-none focus:border-[#58cc02] dark:border-white/10 dark:bg-zinc-900 ${
              status === 'correct' ? 'course-answer-correct' : status === 'wrong' ? 'course-answer-wrong' : ''
            } ${shake ? 'course-answer-shake' : ''}`}
            lang="de"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            ref={inputRef}
            value={typed}
            disabled={status !== 'idle'}
            autoComplete="off"
            enterKeyHint="done"
            onChange={(e) => onTypedChange(e.target.value)}
            onKeyDown={(e) => {
              // 数字键 1–4 随时可选意思（德语词不含数字）：即使还不会拼、或想先选中文
              if (
                step.optionsZh.length > 0 &&
                /^[1-4]$/.test(e.key) &&
                !e.ctrlKey &&
                !e.altKey &&
                !e.metaKey
              ) {
                const opt = step.optionsZh[Number(e.key) - 1]
                if (opt !== undefined) {
                  e.preventDefault()
                  chooseMc(opt)
                  return
                }
              }
              handleKey(e.nativeEvent, true)
            }}
            placeholder="听音拼写…"
          />
          {typedAnswerMatches(typed, step.answerDe) && status === 'idle' ? (
            <div className="mt-3 flex items-center gap-2">
              <span className="text-sm text-zinc-500">拼对了，读一遍：</span>
              <ShadowRead text={step.answerDe} sessionKey={stepKey} capsule label="跟读" />
            </div>
          ) : null}
          {step.optionsZh.length > 0 && (
            <>
              <p className="mt-4 text-sm text-zinc-500">这个词是什么意思？</p>
              <div className={`mt-2 grid gap-2 ${shake ? 'course-answer-shake' : ''}`}>
                {step.optionsZh.map((zh) => {
                  let cls = 'card w-full p-4 text-left text-base transition hover:border-[#58cc02]/60 disabled:opacity-60'
                  if (chosen === zh && zh === step.answerZh) cls += ' course-answer-correct'
                  if (status === 'wrong' && chosen === zh) cls += ' course-answer-wrong'
                  if (status === 'wrong' && zh === step.answerZh) cls += ' course-answer-correct'
                  return (
                    <button
                      key={zh}
                      type="button"
                      disabled={status !== 'idle'}
                      className={cls}
                      onClick={() => chooseMc(zh)}
                    >
                      <span className="shortcut-hint mr-2 inline-block min-w-5 rounded border border-zinc-300 px-1 text-center text-xs text-zinc-400 dark:border-white/20">
                        {step.optionsZh.indexOf(zh) + 1}
                      </span>
                      {zh}
                    </button>
                  )
                })}
              </div>
              {status === 'idle' && step.optionsZh.length > 0 && (
                <p className="mt-2 text-xs text-zinc-400">
                  {typedAnswerMatches(typed, step.answerDe)
                    ? chosen === step.answerZh
                      ? ''
                      : '拼写正确 · 按 1–4 或点选意思'
                    : chosen === step.answerZh
                      ? '意思选对了 · 把单词拼完整'
                      : '拼写和意思都对才过关'}
                </p>
              )}
            </>
          )}
        </>
      )}

      {status === 'wrong' && (
        <div className="mt-4 space-y-3">
          <p className="font-medium text-red-500 dark:text-red-300">
            正确答案：
            <span lang="de">
              {step.kind === 'translate-mc'
                ? step.answerZh
                : step.kind === 'dictation'
                  ? `${step.answerDe} · ${step.answerZh}`
                  : step.kind === 'cloze' || step.kind === 'letter-gap'
                    ? step.answer
                    : step.answerDe}
            </span>
          </p>
          <button type="button" className="btn btn-gold min-h-12 w-full" onClick={onWrongContinue}>
            继续
          </button>
        </div>
      )}
      <button type="button" className="btn btn-ghost mt-4 min-h-12 w-full" onClick={dontKnow}>
        这个不会，记录
      </button>
      <DesktopShortcutHint
        text={step.kind === 'translate-mc' || step.kind === 'dictation' ? TEST_MC_HINT : TEST_TYPED_HINT}
      />
    </div>
  )
}

function InlineMatchStep({
  pairs,
  onDone,
  onMismatch,
  play,
}: {
  pairs: { id: string; german: string; zh: string }[]
  onDone: (mismatchedGermans: string[]) => void
  onMismatch?: (german: string) => void
  /** 点德语词即朗读，加深读音印象 */
  play?: (text: string, rate?: number) => void
}) {
  const [batch, setBatch] = useState<MatchRound | null>(null)
  const [locked, setLocked] = useState<Set<string>>(() => new Set())
  // 双向选择：任一侧先点即选中，点同侧另一项换选，点对侧另一项判定
  const [sel, setSel] = useState<{ side: 'de' | 'zh'; value: string } | null>(null)
  const [wrongPair, setWrongPair] = useState<{ de: string; zh: string } | null>(null)
  const mismatchedRef = useRef<Set<string>>(new Set())

  const pairsKey = pairs.map((p) => p.id).join('|')
  useEffect(() => {
    setBatch(makeMatchRound(pairs, []))
    setLocked(new Set())
    setSel(null)
    setWrongPair(null)
    mismatchedRef.current = new Set()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pairsKey])

  /** 点任意一侧：无选中→选中；同侧→换选/取消；对侧→判定配对。 */
  const pick = (side: 'de' | 'zh', value: string) => {
    if (!batch) return
    const isLocked =
      side === 'de'
        ? locked.has(value)
        : locked.has(batch.pairs.find((p) => p.zh === value)?.german ?? '')
    if (isLocked) return
    // 选中德语侧就朗读（鼠标与键盘路径都经过这里）
    if (side === 'de') play?.(value)
    if (!sel) {
      setSel({ side, value })
      return
    }
    if (sel.side === side) {
      setSel(sel.value === value ? null : { side, value })
      return
    }
    const german = side === 'de' ? value : sel.value
    const zh = side === 'zh' ? value : sel.value
    const result = gradeMatch(german, zh, batch.pairs)
    if (result === 'correct') {
      if (useStore.getState().settings.soundFx !== false) playCorrectSound()
      const willComplete = locked.size + 1 === batch.pairs.length
      setLocked((prev) => new Set(prev).add(german))
      setSel(null)
      if (willComplete) {
        const mismatched = [...mismatchedRef.current]
        window.setTimeout(() => onDone(mismatched), 450)
      }
    } else if (result === 'wrong') {
      if (useStore.getState().settings.soundFx !== false) playWrongSound()
      mismatchedRef.current.add(german)
      onMismatch?.(german)
      setWrongPair({ de: german, zh })
      setSel(null)
      window.setTimeout(
        () => setWrongPair((prev) => (prev && prev.de === german && prev.zh === zh ? null : prev)),
        550,
      )
    }
  }

  const pickRef = useRef(pick)
  pickRef.current = pick
  const batchRef = useRef(batch)
  batchRef.current = batch

  // PC 键盘快捷选择：左列 1–8、右列 Q W E R T Z U I
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      if (isTextInputTarget(e.target)) return
      const b = batchRef.current
      if (!b) return
      const target = matchKeySelection(e.key, b.left.length, b.right.length)
      if (!target) return
      e.preventDefault()
      if (target.side === 'de') pickRef.current('de', b.left[target.index].german)
      else pickRef.current('zh', b.right[target.index])
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  if (!batch) {
    return <p className="text-sm text-zinc-500">准备连线…</p>
  }

  const cellCls = (state: 'idle' | 'sel' | 'locked' | 'wrong') =>
    `card block w-full cursor-pointer p-3 text-center text-sm transition ${
      state === 'sel'
        ? 'border-[#58cc02]/70 bg-duo-soft text-duo'
        : state === 'locked'
          ? 'border-emerald-400/50 bg-emerald-400/10 text-emerald-600 opacity-60'
          : state === 'wrong'
            ? 'border-red-400 bg-red-50 text-red-500'
            : 'hover:border-zinc-300'
    }`

  return (
    <div className="card p-4">
      <p className="mb-1 text-xs font-bold uppercase tracking-wide text-duo">连线</p>
      <p className="mb-4 text-sm text-zinc-500">
        点任意一侧，再点另一侧配对 · {locked.size}/{batch.pairs.length}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-2">
          {batch.left.map((p, i) => (
            <button
              key={p.id}
              type="button"
              className={cellCls(
                locked.has(p.german)
                  ? 'locked'
                  : wrongPair?.de === p.german
                    ? 'wrong'
                    : sel?.side === 'de' && sel.value === p.german
                      ? 'sel'
                      : 'idle',
              )}
              onClick={() => pick('de', p.german)}
            >
              <span className="shortcut-hint mr-2 inline-block min-w-5 rounded border border-zinc-300 px-1 text-center text-xs text-zinc-400 dark:border-white/20">
                {MATCH_LEFT_KEYS[i] ?? ''}
              </span>
              {p.german}
            </button>
          ))}
        </div>
        <div className="space-y-2">
          {batch.right.map((zh, i) => {
            const pairZh = batch.pairs.find((p) => p.zh === zh)
            const isLocked = pairZh ? locked.has(pairZh.german) : false
            return (
              <button
                key={zh}
                type="button"
                className={cellCls(
                  isLocked
                    ? 'locked'
                    : wrongPair?.zh === zh
                      ? 'wrong'
                      : sel?.side === 'zh' && sel.value === zh
                        ? 'sel'
                        : 'idle',
                )}
                onClick={() => pick('zh', zh)}
              >
                <span className="shortcut-hint mr-2 inline-block min-w-5 rounded border border-zinc-300 px-1 text-center text-xs text-zinc-400 dark:border-white/20">
                  {(MATCH_RIGHT_KEYS[i] ?? '').toUpperCase()}
                </span>
                {zh}
              </button>
            )
          })}
        </div>
      </div>
      <DesktopShortcutHint text="键盘：左侧 1–8 · 右侧 Q W E R T Z U I，依次选词配对" />
    </div>
  )
}

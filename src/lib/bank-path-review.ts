import { type BankPathWord, type BankPathChapter } from './bank-path-order'
import type { BankLearnedKey } from './bank-learned'
import { intervalForRetention, schedulerModelOf, updateStability } from './bank-scheduler'
import { loadWordSkillStats } from './bank-answer-events'
import { graduatedHeads } from './word-mastery-score'
import { wordHeadKey } from './word-mastery'
import type { SchedulerModel } from '../types'

export const BANK_PATH_REVIEW_STORAGE_KEY = 'wortweg-bank-path-review-v1'
export const BANK_PATH_COMPLETED_STORAGE_KEY = 'wortweg-bank-path-completed-v1'
export const BANK_PATH_REVIEW_COOLING_DAYS = 14
export const BANK_PATH_CHAPTER_REVIEW_CAP = 20
/** 阶梯重温间隔（天）：学过后 1、3、7、14、30 天各到期一次，过完 30 天档即稳固不再到期。 */
export const BANK_REVIEW_INTERVALS_DAYS = [1, 3, 7, 14, 30] as const
export const BANK_REVIEW_STABLE_STAGE = BANK_REVIEW_INTERVALS_DAYS.length

export interface BankPathReviewState {
  /** key -> YYYY-MM-DD when marked learned / last successful review */
  learnedDay: Record<string, string>
  /** key -> ladder stage index into BANK_REVIEW_INTERVALS_DAYS (>= length = stable) */
  stage?: Record<string, number>
  /** key -> next due day (YYYY-MM-DD); absent for stable words */
  nextDueDay?: Record<string, string>
  /** key -> day the stage last advanced, so same-day repeat corrects don't skip rungs */
  stageDay?: Record<string, string>
  /** key -> FSRS 式稳定性（天），shadow/stability 模式维护 */
  stabS?: Record<string, number>
  /** key -> FSRS 式难度 1-10 */
  stabD?: Record<string, number>
  /** key -> 稳定性上次更新日（同日多次答对只更新一次） */
  stabDay?: Record<string, string>
  /** first open day after feature; used to migrate old learned keys */
  migratedAt?: string
  /** key -> chapter number currently assigned for insertion (due or immediate fail retry) */
  assignedChapter?: Record<string, number>
  /** keys that must reappear in a later chapter without waiting 14 days */
  immediateRetry?: Record<string, true>
}

type ReadStorage = Pick<Storage, 'getItem'>
type WriteStorage = Pick<Storage, 'setItem'>
type FullStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

function defaultStorage(): Storage | undefined {
  try {
    if (typeof globalThis.localStorage !== 'undefined') return globalThis.localStorage
  } catch {
    /* ignore */
  }
  return undefined
}

// ---------- alias helpers ----------

/**
 * All learned-storage keys that refer to this path word: the canonical key plus
 * every alias key. Missing / empty `aliasKeys` is treated as `[key]`.
 */
export function bankPathWordKeys(word: BankPathWord): string[] {
  const aliases = word.aliasKeys && word.aliasKeys.length > 0 ? word.aliasKeys : []
  return Array.from(new Set([word.key, ...aliases]))
}

/**
 * Given any key (canonical or alias) of a path word, return every key that
 * refers to the same word. Falls back to `[key]` when the word is unknown.
 */
export function expandBankPathLearnedKeys(
  key: BankLearnedKey,
  chapters: BankPathChapter[],
): string[] {
  for (const ch of chapters) {
    for (const w of ch.newWords) {
      const keys = bankPathWordKeys(w)
      if (keys.includes(key)) return keys
    }
  }
  return [key]
}

// ---------- day math (local calendar days) ----------

function parseDay(day: string): Date {
  const [y, m, d] = day.split('-').map((n) => Number.parseInt(n, 10))
  return new Date(y, (m ?? 1) - 1, d ?? 1)
}

function toDayKey(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${dd}`
}

export function addCalendarDays(day: string, deltaDays: number): string {
  const d = parseDay(day)
  d.setDate(d.getDate() + deltaDays)
  return toDayKey(d)
}

/** Learned day = day 1; due on day 14 => learnedDay + 13 calendar days. */
export function reviewDueDay(learnedDay: string): string {
  return addCalendarDays(learnedDay, BANK_PATH_REVIEW_COOLING_DAYS - 1)
}

export function isReviewDue(learnedDay: string, today: string): boolean {
  return today >= reviewDueDay(learnedDay)
}

// ---------- persistence ----------

export function loadBankPathReview(storage?: ReadStorage): BankPathReviewState {
  const s = storage ?? defaultStorage()
  const raw = s?.getItem(BANK_PATH_REVIEW_STORAGE_KEY)
  if (!raw) return { learnedDay: {} }
  try {
    const parsed = JSON.parse(raw) as BankPathReviewState
    return {
      learnedDay: parsed.learnedDay ?? {},
      stage: parsed.stage,
      nextDueDay: parsed.nextDueDay,
      stageDay: parsed.stageDay,
      stabS: parsed.stabS,
      stabD: parsed.stabD,
      stabDay: parsed.stabDay,
      migratedAt: parsed.migratedAt,
      assignedChapter: parsed.assignedChapter,
      immediateRetry: parsed.immediateRetry,
    }
  } catch {
    return { learnedDay: {} }
  }
}

export function saveBankPathReview(state: BankPathReviewState, storage?: WriteStorage): void {
  const s = storage ?? defaultStorage()
  s?.setItem(BANK_PATH_REVIEW_STORAGE_KEY, JSON.stringify(state))
}

export function clearBankPathReview(storage?: FullStorage): void {
  const s = storage ?? defaultStorage()
  s?.removeItem(BANK_PATH_REVIEW_STORAGE_KEY)
  s?.removeItem(BANK_PATH_COMPLETED_STORAGE_KEY)
}

// ---------- core API ----------

/** 作答质量：流利通过正常进档；吃力通过（答对但慢/重播/删改多）不进档、次日再测。答错走 markPathWordFailed。 */
export type PathWordQuality = 'fluent' | 'effortful'

export function markPathWordLearned(
  key: BankLearnedKey,
  today: string,
  storage?: WriteStorage,
  aliasKeys?: readonly string[],
  quality: PathWordQuality = 'fluent',
  modelParam: SchedulerModel = 'ladder',
  grade?: number,
): BankPathReviewState {
  const state = loadBankPathReview(storage as ReadStorage | undefined)
  const model = schedulerModelOf(modelParam)
  const allKeys = [key, ...(aliasKeys ?? [])]
  const prevSuccessDay = resolveLearnedDay(state, allKeys)
  // Ladder: first success enters stage 0 (due +1d); a success on a later day
  // advances one rung. Same-day repeat corrects (several test steps per word)
  // must not skip rungs — stageDay records the day the stage last advanced.
  // Effortful success (correct but slow/replayed/edited) holds the rung and
  // is due again tomorrow instead of advancing.
  const prevStage = firstRecorded(state.stage, allKeys)
  const prevStageDay = firstRecorded(state.stageDay, allKeys)
  const effortfulHold = quality === 'effortful' && prevStage !== undefined && prevStage < BANK_REVIEW_STABLE_STAGE
  let stage: number
  if (effortfulHold) stage = prevStage
  else if (prevStage !== undefined && prevStageDay === today) stage = prevStage
  else if (prevStage === undefined) stage = 0
  else stage = Math.min(prevStage + 1, BANK_REVIEW_STABLE_STAGE)

  state.learnedDay[key] = today
  if (!state.stage) state.stage = {}
  if (!state.stageDay) state.stageDay = {}
  if (!state.nextDueDay) state.nextDueDay = {}
  // Canonical key owns the ladder records; clear alias copies so they can't win resolution.
  for (const k of aliasKeys ?? []) {
    delete state.stage[k]
    delete state.stageDay[k]
    delete state.nextDueDay[k]
  }
  state.stage[key] = stage
  state.stageDay[key] = today
  if (stage >= BANK_REVIEW_STABLE_STAGE) delete state.nextDueDay[key]
  else if (effortfulHold) state.nextDueDay[key] = addCalendarDays(today, 1)
  else state.nextDueDay[key] = addCalendarDays(today, BANK_REVIEW_INTERVALS_DAYS[stage])

  // 稳定性模型：shadow 只旁路更新 S/D（到期仍走阶梯）；stability 用 S 反解到期日。
  if (model !== 'ladder') {
    const german = key.split('::').slice(1).join('::') || key
    const categoryId = key.split('::')[0]
    const prevS = firstRecorded(state.stabS, allKeys)
    const prevD = firstRecorded(state.stabD, allKeys)
    const alreadyToday = firstRecorded(state.stabDay, allKeys) === today
    if (!alreadyToday) {
      const elapsed = prevSuccessDay
        ? Math.max(0, Math.round((parseDay(today).getTime() - parseDay(prevSuccessDay).getTime()) / 86_400_000))
        : 0
      const updated = updateStability(
        prevS !== undefined ? { s: prevS, d: prevD ?? 5 } : undefined,
        grade ?? (quality === 'effortful' ? 2 : 3),
        elapsed,
        german,
        categoryId,
      )
      if (!state.stabS) state.stabS = {}
      if (!state.stabD) state.stabD = {}
      if (!state.stabDay) state.stabDay = {}
      for (const k of aliasKeys ?? []) {
        delete state.stabS[k]
        delete state.stabD[k]
        delete state.stabDay[k]
      }
      state.stabS[key] = updated.s
      state.stabD[key] = updated.d
      state.stabDay[key] = today
      if (model === 'stability') {
        if (!state.nextDueDay) state.nextDueDay = {}
        state.nextDueDay[key] = addCalendarDays(today, intervalForRetention(updated.s))
      }
    } else if (model === 'stability' && prevS !== undefined) {
      // 同日后续答对不重复涨 S，但到期仍按今日已更新的 S（别被阶梯分支覆盖回阶梯日）
      if (!state.nextDueDay) state.nextDueDay = {}
      state.nextDueDay[key] = addCalendarDays(today, intervalForRetention(prevS))
    }
  }
  if (Object.keys(state.nextDueDay).length === 0) delete state.nextDueDay
  // Clear retry / assignment on the canonical key and every alias so a stale
  // alias flag cannot keep resurfacing the word.
  for (const k of allKeys) {
    delete state.immediateRetry?.[k]
    delete state.assignedChapter?.[k]
  }
  if (state.immediateRetry && Object.keys(state.immediateRetry).length === 0) delete state.immediateRetry
  if (state.assignedChapter && Object.keys(state.assignedChapter).length === 0) delete state.assignedChapter
  saveBankPathReview(state, storage)
  return state
}

/**
 * Clears cooling for the word on its canonical key and (when known) every alias
 * key, then flags an immediate retry on the canonical key.
 */
export function markPathWordFailed(
  key: BankLearnedKey,
  storage?: WriteStorage,
  aliasKeys?: readonly string[],
): BankPathReviewState {
  const state = loadBankPathReview(storage as ReadStorage | undefined)
  for (const k of [key, ...(aliasKeys ?? [])]) {
    delete state.learnedDay[k]
    delete state.assignedChapter?.[k]
    delete state.stage?.[k]
    delete state.nextDueDay?.[k]
    delete state.stageDay?.[k]
    delete state.stabS?.[k]
    delete state.stabD?.[k]
    delete state.stabDay?.[k]
  }
  if (state.stage && Object.keys(state.stage).length === 0) delete state.stage
  if (state.nextDueDay && Object.keys(state.nextDueDay).length === 0) delete state.nextDueDay
  if (state.stageDay && Object.keys(state.stageDay).length === 0) delete state.stageDay
  if (state.stabS && Object.keys(state.stabS).length === 0) delete state.stabS
  if (state.stabD && Object.keys(state.stabD).length === 0) delete state.stabD
  if (state.stabDay && Object.keys(state.stabDay).length === 0) delete state.stabDay
  if (!state.immediateRetry) state.immediateRetry = {}
  state.immediateRetry[key] = true
  saveBankPathReview(state, storage)
  return state
}

export function ensureReviewMigration(
  learnedKeys: Iterable<BankLearnedKey>,
  today: string,
  storage?: WriteStorage,
): BankPathReviewState {
  const state = loadBankPathReview(storage as ReadStorage | undefined)
  if (!state.migratedAt) {
    state.migratedAt = today
    if (!state.stage) state.stage = {}
    if (!state.nextDueDay) state.nextDueDay = {}
    if (!state.stageDay) state.stageDay = {}
    for (const key of learnedKeys) {
      if (!(key in state.learnedDay)) {
        state.learnedDay[key] = today
        // Migrated words keep the old ~14-day cadence: enter at the 14-day rung.
        state.stage[key] = 3
        state.stageDay[key] = today
        state.nextDueDay[key] = addCalendarDays(today, BANK_PATH_REVIEW_COOLING_DAYS - 1)
      }
    }
    saveBankPathReview(state, storage)
  }
  return state
}

export function loadCompletedChapters(storage?: ReadStorage): Set<number> {
  const s = storage ?? defaultStorage()
  const raw = s?.getItem(BANK_PATH_COMPLETED_STORAGE_KEY)
  const out = new Set<number>()
  if (!raw) return out
  try {
    const arr = JSON.parse(raw) as number[]
    for (const n of arr) out.add(n)
  } catch {
    /* ignore */
  }
  return out
}

export function saveCompletedChapters(chapters: Iterable<number>, storage?: WriteStorage): void {
  const s = storage ?? defaultStorage()
  const arr = Array.from(new Set(chapters)).sort((a, b) => a - b)
  s?.setItem(BANK_PATH_COMPLETED_STORAGE_KEY, JSON.stringify(arr))
}

export function markChapterCompleted(chapter: number, storage?: WriteStorage): Set<number> {
  const set = loadCompletedChapters(storage as ReadStorage | undefined)
  set.add(chapter)
  saveCompletedChapters(set, storage)
  return set
}

/** Lowest chapter in 1..total not completed; if all complete, returns totalChapters. */
export function currentChapterNumber(totalChapters: number, completed: ReadonlySet<number>): number {
  for (let c = 1; c <= totalChapters; c++) {
    if (!completed.has(c)) return c
  }
  return totalChapters
}

export interface BankPathChapterPlan {
  chapter: number
  newWords: BankPathWord[]
  reviewWords: Array<BankPathWord & { review: true }>
  sessionWords: Array<BankPathWord & { review?: boolean }>
}

interface Candidate {
  word: BankPathWord
  /** canonical key, used for assignment bookkeeping */
  key: string
  /** canonical + alias keys that refer to this word */
  allKeys: string[]
  originalChapter: number
  dueDay: string
  immediate: boolean
}

/** canonical learnedDay wins; otherwise earliest learnedDay among aliases. */
function resolveLearnedDay(
  state: BankPathReviewState,
  allKeys: string[],
): string | undefined {
  const canonical = allKeys[0]
  const direct = state.learnedDay[canonical]
  if (direct) return direct
  let earliest: string | undefined
  for (let i = 1; i < allKeys.length; i++) {
    const d = state.learnedDay[allKeys[i]]
    if (d && (earliest === undefined || d < earliest)) earliest = d
  }
  return earliest
}

/** First recorded value across canonical + alias keys (canonical wins). */
function firstRecorded<T>(rec: Record<string, T> | undefined, allKeys: string[]): T | undefined {
  if (!rec) return undefined
  for (const k of allKeys) {
    if (rec[k] !== undefined) return rec[k]
  }
  return undefined
}

/**
 * Next due day for a word: explicit nextDueDay wins; otherwise stage ladder
 * from the last-success day; legacy records (no stage) keep the old +13 cadence.
 * Stable words (stage beyond the ladder) return undefined = never due.
 */
export function resolveNextDueDay(
  state: BankPathReviewState,
  allKeys: string[],
  learnedDay?: string,
): string | undefined {
  const explicit = firstRecorded(state.nextDueDay, allKeys)
  if (explicit) return explicit
  const stage = firstRecorded(state.stage, allKeys)
  const base = learnedDay ?? resolveLearnedDay(state, allKeys)
  if (stage !== undefined) {
    if (stage >= BANK_REVIEW_STABLE_STAGE || !base) return undefined
    return addCalendarDays(base, BANK_REVIEW_INTERVALS_DAYS[stage])
  }
  return base ? reviewDueDay(base) : undefined
}

function resolveImmediate(state: BankPathReviewState, allKeys: string[]): boolean {
  for (const k of allKeys) {
    if (state.immediateRetry?.[k] === true) return true
  }
  return false
}

/** assignedChapter may live on the canonical key or an alias; prefer canonical. */
function resolveAssigned(state: BankPathReviewState, allKeys: string[]): number | undefined {
  const canonical = allKeys[0]
  const direct = state.assignedChapter?.[canonical]
  if (direct !== undefined) return direct
  for (let i = 1; i < allKeys.length; i++) {
    const a = state.assignedChapter?.[allKeys[i]]
    if (a !== undefined) return a
  }
  return undefined
}

export function planBankPathChapters(input: {
  chapters: BankPathChapter[]
  learned: ReadonlySet<BankLearnedKey>
  review: BankPathReviewState
  today: string
  completedChapters: ReadonlySet<number>
}): { plans: BankPathChapterPlan[]; review: BankPathReviewState } {
  const { chapters, learned, today, completedChapters } = input
  const state: BankPathReviewState = {
    learnedDay: { ...input.review.learnedDay },
    stage: input.review.stage ? { ...input.review.stage } : undefined,
    nextDueDay: input.review.nextDueDay ? { ...input.review.nextDueDay } : undefined,
    stageDay: input.review.stageDay ? { ...input.review.stageDay } : undefined,
    stabS: input.review.stabS ? { ...input.review.stabS } : undefined,
    stabD: input.review.stabD ? { ...input.review.stabD } : undefined,
    stabDay: input.review.stabDay ? { ...input.review.stabDay } : undefined,
    migratedAt: input.review.migratedAt,
    assignedChapter: { ...(input.review.assignedChapter ?? {}) },
    immediateRetry: { ...(input.review.immediateRetry ?? {}) },
  }

  const wordByKey = new Map<string, { word: BankPathWord; chapter: number }>()
  for (const ch of chapters) {
    for (const w of ch.newWords) wordByKey.set(w.key, { word: w, chapter: ch.chapter })
  }

  const maxChapter = chapters.length > 0 ? Math.max(...chapters.map((c) => c.chapter)) : 0

  // 掌握分达标（正确率 + 记忆保持率）的词退出复习：不插入任何章节；刚答错的立即重试不滤。
  const graduated = graduatedHeads(loadWordSkillStats(), input.review, today)

  const candidates: Candidate[] = []
  for (const [key, entry] of wordByKey) {
    const word = entry.word
    const allKeys = bankPathWordKeys(word)
    const immediate = resolveImmediate(state, allKeys)
    let learnedDay = resolveLearnedDay(state, allKeys)
    if (immediate) {
      // Immediate retries ignore cooling; learnedDay should already be cleared.
      if (learnedDay) continue
    } else {
      if (graduated.has(wordHeadKey(word.german))) continue
      // Learned under the canonical key or any alias key counts as learned.
      const isLearned = allKeys.some((k) => learned.has(k))
      if (!isLearned) continue
      if (!learnedDay) {
        // Learned only via an alias (or canonical) with no recorded day: start
        // cooling from migratedAt so it is not inserted on the migration day.
        if (state.migratedAt) learnedDay = state.migratedAt
        else continue
      }
      const nd = resolveNextDueDay(state, allKeys, learnedDay)
      if (!nd || today < nd) continue
      candidates.push({
        word,
        key,
        allKeys,
        originalChapter: entry.chapter,
        dueDay: nd,
        immediate,
      })
      continue
    }
    candidates.push({
      word,
      key,
      allKeys,
      originalChapter: entry.chapter,
      dueDay: learnedDay ? resolveNextDueDay(state, allKeys, learnedDay) ?? today : today,
      immediate,
    })
  }

  candidates.sort((a, b) => {
    if (a.immediate !== b.immediate) return a.immediate ? -1 : 1
    if (a.dueDay !== b.dueDay) return a.dueDay < b.dueDay ? -1 : 1
    return a.word.orderIndex - b.word.orderIndex
  })

  const perChapterReviews = new Map<number, Array<BankPathWord & { review: true }>>()
  const assigned = new Map<string, number>()
  const reviewCount = (c: number) => perChapterReviews.get(c)?.length ?? 0

  const findChapter = (minChapter: number): number | null => {
    for (let c = minChapter + 1; c <= maxChapter; c++) {
      if (completedChapters.has(c)) continue
      if (reviewCount(c) >= BANK_PATH_CHAPTER_REVIEW_CAP) continue
      return c
    }
    return null
  }

  for (const cand of candidates) {
    const prev = resolveAssigned(state, cand.allKeys)
    if (prev !== undefined && !completedChapters.has(prev) && prev > cand.originalChapter) {
      // Keep prior assignment if still valid and has room, else reassign.
      if (reviewCount(prev) < BANK_PATH_CHAPTER_REVIEW_CAP) {
        const list = perChapterReviews.get(prev) ?? []
        list.push({ ...cand.word, review: true })
        perChapterReviews.set(prev, list)
        assigned.set(cand.key, prev)
        continue
      }
    }
    const target = findChapter(cand.originalChapter)
    if (target === null) continue
    const list = perChapterReviews.get(target) ?? []
    list.push({ ...cand.word, review: true })
    perChapterReviews.set(target, list)
    assigned.set(cand.key, target)
  }

  const plans: BankPathChapterPlan[] = chapters.map((ch) => {
    const reviewWords = perChapterReviews.get(ch.chapter) ?? []
    return {
      chapter: ch.chapter,
      newWords: ch.newWords,
      reviewWords,
      sessionWords: [...ch.newWords, ...reviewWords],
    }
  })

  const nextAssigned: Record<string, number> = {}
  for (const [k, c] of assigned) nextAssigned[k] = c

  const nextRetry = { ...(state.immediateRetry ?? {}) }
  // Keep immediateRetry flags until markPathWordLearned clears them.

  const next: BankPathReviewState = {
    learnedDay: state.learnedDay,
    stage: state.stage && Object.keys(state.stage).length ? state.stage : undefined,
    nextDueDay:
      state.nextDueDay && Object.keys(state.nextDueDay).length ? state.nextDueDay : undefined,
    stageDay: state.stageDay && Object.keys(state.stageDay).length ? state.stageDay : undefined,
    stabS: state.stabS && Object.keys(state.stabS).length ? state.stabS : undefined,
    stabD: state.stabD && Object.keys(state.stabD).length ? state.stabD : undefined,
    stabDay: state.stabDay && Object.keys(state.stabDay).length ? state.stabDay : undefined,
    migratedAt: state.migratedAt,
    assignedChapter: Object.keys(nextAssigned).length ? nextAssigned : undefined,
    immediateRetry: Object.keys(nextRetry).length ? nextRetry : undefined,
  }

  return { plans, review: next }
}

export type ReviewPoolMode = 'due' | 'lastWeek' | 'all'

/** today 所在周的周一（本地日历周，周一起）。 */
export function mondayOfDay(day: string): string {
  const d = parseDay(day)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return toDayKey(d)
}

/**
 * 跨章复习词池（不按章节分组）：
 * - due：到期 + 立即重试，按到期日升序（最逾期先测）；
 * - lastWeek：最近一次成功日落在上一自然周的词，按成功日倒序；
 * - all：全部已学词，按词库顺序。
 * limit 未给时 due 默认截到每批上限，其余模式返回全池（由调用方切批）。
 */
export function reviewPoolWords(input: {
  chapters: BankPathChapter[]
  learned: ReadonlySet<BankLearnedKey>
  review: BankPathReviewState
  today: string
  mode?: ReviewPoolMode
  limit?: number
}): BankPathWord[] {
  const { chapters, learned, today } = input
  const mode = input.mode ?? 'due'
  const limit = input.limit ?? (mode === 'due' ? BANK_PATH_CHAPTER_REVIEW_CAP : Number.MAX_SAFE_INTEGER)
  const state = input.review
  // due 池滤掉掌握达标词（正确率 + 保持率）；all/lastWeek 是用户主动选的池子，不滤。
  const graduated = mode === 'due' ? graduatedHeads(loadWordSkillStats(), state, today) : new Set<string>()
  const monday = mondayOfDay(today)
  const lastWeekStart = addCalendarDays(monday, -7)
  const lastWeekEnd = addCalendarDays(monday, -1)
  const pool: Array<{ word: BankPathWord; dueDay: string; immediate: boolean; lastDay: string }> = []
  for (const ch of chapters) {
    for (const word of ch.newWords) {
      const allKeys = bankPathWordKeys(word)
      const immediate = resolveImmediate(state, allKeys)
      let learnedDay = resolveLearnedDay(state, allKeys)
      const lastDay = firstRecorded(state.stageDay, allKeys) ?? learnedDay ?? ''
      if (mode === 'all') {
        if (allKeys.some((k) => learned.has(k)) || learnedDay) {
          pool.push({ word, dueDay: today, immediate, lastDay })
        }
        continue
      }
      if (immediate) {
        if (learnedDay) continue
        if (mode === 'due') pool.push({ word, dueDay: today, immediate, lastDay })
        continue
      }
      if (graduated.has(wordHeadKey(word.german))) continue
      if (mode === 'lastWeek') {
        if (!learnedDay && !lastDay) continue
        if (lastDay < lastWeekStart || lastDay > lastWeekEnd) continue
        pool.push({ word, dueDay: lastDay, immediate, lastDay })
        continue
      }
      if (!allKeys.some((k) => learned.has(k))) continue
      if (!learnedDay) {
        if (!state.migratedAt) continue
        learnedDay = state.migratedAt
      }
      const nd = resolveNextDueDay(state, allKeys, learnedDay)
      if (!nd || today < nd) continue
      pool.push({ word, dueDay: nd, immediate, lastDay })
    }
  }
  pool.sort((a, b) => {
    if (mode === 'lastWeek' && a.lastDay !== b.lastDay) return a.lastDay < b.lastDay ? 1 : -1
    if (mode === 'due') {
      if (a.immediate !== b.immediate) return a.immediate ? -1 : 1
      if (a.dueDay !== b.dueDay) return a.dueDay < b.dueDay ? -1 : 1
    }
    return a.word.orderIndex - b.word.orderIndex
  })
  return pool.slice(0, Math.max(0, limit)).map((d) => d.word)
}

/** 今日到期（含立即重试）的词池，供「今日到期重温」直接组测试（默认每批上限）。 */
export function dueReviewWords(input: {
  chapters: BankPathChapter[]
  learned: ReadonlySet<BankLearnedKey>
  review: BankPathReviewState
  today: string
  limit?: number
}): BankPathWord[] {
  return reviewPoolWords({ ...input, mode: 'due' })
}

export function sessionWordsForChapter(
  plan: BankPathChapterPlan,
): Array<BankPathWord & { review?: boolean }> {
  return plan.sessionWords
}

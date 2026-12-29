/**
 * 课程进度：多课程支持、顺序/自由解锁、Leitner SRS 盒子、错题本。
 * 使用独立 localStorage 键，不改 wortweg-storage。
 */
import type { CourseBox, CourseId } from '../data/courses/types'
import {
  ALL_UNITS,
  COURSES,
  courseById,
  courseOfUnit,
  findItemRef,
  findListenRef,
} from '../data/courses/catalog'

export const COURSE_PROGRESS_KEY = 'wortweg-course-progress'

export interface CourseItemProgress {
  box: CourseBox
  dueAt: number
  correctCount: number
  wrongCount: number
  lastResult: 'correct' | 'wrong' | null
}

export interface CourseErrorEntry {
  itemId: string
  unitId: string
  unresolved: boolean
  updatedAt: number
  wrongCount: number
}

export interface CourseWordsInProgress {
  unitId: string
  step: 'teach' | 'listen' | 'practice'
  teachIdx: number
  practiceIdx: number
  /** 已生成的练习题快照（JSON 可序列化） */
  practiceItems: unknown[]
  /** 听力中途：0 = 小故事，1 = 小播客 */
  listenPieceIdx?: number
  listenPhase?: 'audio' | 'quiz'
  listenQuestionIdx?: number
  /** 当前片段已揭示到的行下标；未揭示用 -1 / omit */
  listenLineIdx?: number
}

export interface CourseProgressState {
  version: 1
  courseId: 'a1-path'
  /** 当前选中的课程标签 */
  activeCourseId?: CourseId
  /** 是否允许自由选课（有基础者跳过前置顺序限制） */
  unlockAll?: boolean
  /** 已完成练习的单元 id（跨课程共享，按完成顺序） */
  completedUnitIds: string[]
  items: Record<string, CourseItemProgress>
  errors: CourseErrorEntry[]
  /** 词课中途进度；缺省兼容旧数据 */
  inProgress?: CourseWordsInProgress | null
  /** Best star score per unit (1–5). Optional for old saves. */
  unitStars?: Record<string, 1 | 2 | 3 | 4 | 5>
  updatedAt: number
}

const BOX_INTERVAL_MS: Record<CourseBox, number> = {
  1: 1 * 24 * 60 * 60 * 1000,
  2: 3 * 24 * 60 * 60 * 1000,
  3: 7 * 24 * 60 * 60 * 1000,
  4: 14 * 24 * 60 * 60 * 1000,
}

const VALID_COURSE_IDS = new Set<CourseId>(COURSES.map((c) => c.id))

export function emptyProgress(now = Date.now()): CourseProgressState {
  return {
    version: 1,
    courseId: 'a1-path',
    activeCourseId: 'a1-path',
    unlockAll: false,
    completedUnitIds: [],
    items: {},
    errors: [],
    inProgress: null,
    updatedAt: now,
  }
}

export function activeCourseIdOf(state: CourseProgressState): CourseId {
  if (state.activeCourseId && VALID_COURSE_IDS.has(state.activeCourseId)) {
    return state.activeCourseId
  }
  return 'a1-path'
}

export function setActiveCourse(
  state: CourseProgressState,
  courseId: CourseId,
  now = Date.now(),
): CourseProgressState {
  return { ...state, activeCourseId: courseId, updatedAt: now }
}

export function setUnlockAll(
  state: CourseProgressState,
  unlockAll: boolean,
  now = Date.now(),
): CourseProgressState {
  return { ...state, unlockAll, updatedAt: now }
}

export function loadCourseProgress(): CourseProgressState {
  if (typeof localStorage === 'undefined') return emptyProgress()
  try {
    const raw = localStorage.getItem(COURSE_PROGRESS_KEY)
    if (!raw) return emptyProgress()
    const parsed = JSON.parse(raw) as CourseProgressState
    if (parsed?.version !== 1 || parsed.courseId !== 'a1-path') return emptyProgress()
    if (!Array.isArray(parsed.completedUnitIds) || typeof parsed.items !== 'object' || !parsed.items) {
      return emptyProgress()
    }
    if (!Array.isArray(parsed.errors)) parsed.errors = []
    if (!('inProgress' in parsed)) parsed.inProgress = null
    if (!parsed.unitStars || typeof parsed.unitStars !== 'object') parsed.unitStars = {}
    if (!parsed.activeCourseId || !VALID_COURSE_IDS.has(parsed.activeCourseId)) {
      parsed.activeCourseId = 'a1-path'
    }
    if (typeof parsed.unlockAll !== 'boolean') parsed.unlockAll = false
    if (parsed.inProgress != null) {
      const ip = parsed.inProgress as CourseWordsInProgress
      if (
        !ip ||
        typeof ip.unitId !== 'string' ||
        (ip.step !== 'teach' && ip.step !== 'practice' && ip.step !== 'listen') ||
        typeof ip.teachIdx !== 'number' ||
        typeof ip.practiceIdx !== 'number' ||
        !Array.isArray(ip.practiceItems)
      ) {
        parsed.inProgress = null
      } else if (ip.step === 'listen') {
        const phaseOk = ip.listenPhase === 'audio' || ip.listenPhase === 'quiz' || ip.listenPhase == null
        const pieceOk = ip.listenPieceIdx == null || typeof ip.listenPieceIdx === 'number'
        const qOk = ip.listenQuestionIdx == null || typeof ip.listenQuestionIdx === 'number'
        const lineOk = ip.listenLineIdx == null || typeof ip.listenLineIdx === 'number'
        if (!phaseOk || !pieceOk || !qOk || !lineOk) parsed.inProgress = null
      }
    }
    return parsed
  } catch {
    return emptyProgress()
  }
}

export function saveCourseProgress(state: CourseProgressState): void {
  if (typeof localStorage === 'undefined') return
  const next = { ...state, updatedAt: Date.now() }
  localStorage.setItem(COURSE_PROGRESS_KEY, JSON.stringify(next))
}

export function completedCount(
  state: CourseProgressState,
  courseId: CourseId = 'a1-path',
): number {
  const course = courseById(courseId)
  return state.completedUnitIds.filter((id) => course.units.includes(id)).length
}

export function totalCompletedUnits(state: CourseProgressState): number {
  const valid = new Set(ALL_UNITS.map((u) => u.id))
  return new Set(state.completedUnitIds.filter((id) => valid.has(id))).size
}

/** 单元是否已完成。 */
export function isUnitCompleted(state: CourseProgressState, unitId: string): boolean {
  return state.completedUnitIds.includes(unitId)
}

/** 选修单元（elective）：不完成不阻挡后续解锁，当前课推荐跳过。 */
export function isElectiveUnit(unitId: string): boolean {
  return ALL_UNITS.find((u) => u.id === unitId)?.elective === true
}

/**
 * 可进入：自由模式下全部解锁；否则已完成课可重玩，未完成课须同课程更早的必修课均已完成。
 * 每门课程第 1 节必修课默认解锁。
 */
export function isUnitUnlocked(state: CourseProgressState, unitId: string): boolean {
  const course = courseOfUnit(unitId)
  if (!course) return false
  if (state.unlockAll) return true
  if (isUnitCompleted(state, unitId)) return true
  const idx = course.units.indexOf(unitId)
  if (idx < 0) return false
  for (let i = 0; i < idx; i++) {
    if (isElectiveUnit(course.units[i])) continue
    if (!isUnitCompleted(state, course.units[i])) return false
  }
  return true
}

/** 指定课程中当前应继续的课（第一个未完成且已解锁的必修单元；选修不作为当前推荐）。 */
export function currentUnitId(
  state: CourseProgressState,
  courseId: CourseId = 'a1-path',
): string | null {
  const course = courseById(courseId)
  for (const id of course.units) {
    if (isElectiveUnit(id)) continue
    if (!isUnitCompleted(state, id) && isUnitUnlocked(state, id)) return id
  }
  return null
}

/** 同课程中的下一课 id。 */
export function nextUnitId(unitId: string): string | null {
  const course = courseOfUnit(unitId)
  if (!course) return null
  const idx = course.units.indexOf(unitId)
  if (idx < 0 || idx >= course.units.length - 1) return null
  return course.units[idx + 1]
}

function clampBox(n: number): CourseBox {
  if (n <= 1) return 1
  if (n === 2) return 2
  if (n === 3) return 3
  return 4
}

export function dueAfterBox(box: CourseBox, now = Date.now()): number {
  return now + BOX_INTERVAL_MS[box]
}

/** 完成一课后：词课词条进入 box 1，due 一天后；不覆盖已有更高 box。 */
export function completeUnit(
  state: CourseProgressState,
  unitId: string,
  now = Date.now(),
): CourseProgressState {
  const unit = ALL_UNITS.find((u) => u.id === unitId)
  if (!unit) return state
  if (!isUnitUnlocked(state, unitId) && !isUnitCompleted(state, unitId)) return state

  const items = { ...state.items }
  if (unit.kind === 'words') {
    for (const item of unit.items ?? []) {
      const prev = items[item.id]
      if (!prev) {
        items[item.id] = {
          box: 1,
          dueAt: dueAfterBox(1, now),
          correctCount: 0,
          wrongCount: 0,
          lastResult: null,
        }
      }
    }
  }

  const completedUnitIds = state.completedUnitIds.includes(unitId)
    ? state.completedUnitIds
    : [...state.completedUnitIds, unitId]

  const inProgress =
    state.inProgress?.unitId === unitId ? null : state.inProgress ?? null

  return { ...state, items, completedUnitIds, inProgress, updatedAt: now }
}

/** Persist best-of stars for a completed unit (1–5). */
export function recordUnitStars(
  state: CourseProgressState,
  unitId: string,
  stars: number,
  now = Date.now(),
): CourseProgressState {
  const nextStars = Math.max(1, Math.min(5, Math.round(stars))) as 1 | 2 | 3 | 4 | 5
  const prev = state.unitStars?.[unitId]
  const best = prev != null ? (Math.max(prev, nextStars) as 1 | 2 | 3 | 4 | 5) : nextStars
  return {
    ...state,
    unitStars: { ...(state.unitStars ?? {}), [unitId]: best },
    updatedAt: now,
  }
}

export function unitStarsFor(state: CourseProgressState, unitId: string): 1 | 2 | 3 | 4 | 5 | null {
  const v = state.unitStars?.[unitId]
  if (v === 1 || v === 2 || v === 3 || v === 4 || v === 5) return v
  return null
}

export function unresolvedErrors(state: CourseProgressState): CourseErrorEntry[] {
  return state.errors.filter((e) => e.unresolved)
}

export function addError(
  state: CourseProgressState,
  itemId: string,
  now = Date.now(),
): CourseProgressState {
  const itemRef = findItemRef(itemId)
  const listenRef = findListenRef(itemId)
  if (!itemRef && !listenRef) return state
  const unitId = itemRef?.unit.id ?? listenRef!.unit.id
  const errors = state.errors.slice()
  const idx = errors.findIndex((e) => e.itemId === itemId)
  if (idx >= 0) {
    const prev = errors[idx]
    errors[idx] = {
      ...prev,
      unresolved: true,
      updatedAt: now,
      wrongCount: prev.wrongCount + 1,
      unitId,
    }
  } else {
    errors.push({
      itemId,
      unitId,
      unresolved: true,
      updatedAt: now,
      wrongCount: 1,
    })
  }

  // 词条错题才写 SRS；听力题只进错题本
  if (!itemRef) {
    return { ...state, errors, updatedAt: now }
  }

  const items = { ...state.items }
  const prev = items[itemId]
  items[itemId] = {
    box: 1,
    dueAt: now,
    correctCount: prev?.correctCount ?? 0,
    wrongCount: (prev?.wrongCount ?? 0) + 1,
    lastResult: 'wrong',
  }

  return { ...state, errors, items, updatedAt: now }
}

/** 错题练对：标记 resolved，并按 SRS 提升一盒。 */
export function resolveErrorCorrect(
  state: CourseProgressState,
  itemId: string,
  now = Date.now(),
): CourseProgressState {
  const errors = state.errors.map((e) =>
    e.itemId === itemId ? { ...e, unresolved: false, updatedAt: now } : e,
  )
  const next = { ...state, errors, updatedAt: now }
  // 听力错题：只标记已解决，不造词条 SRS
  if (!findItemRef(itemId)) return next
  return recordReviewCorrect(next, itemId, now)
}

/** 错题再错：保持 unresolved，降回 box 1。 */
export function resolveErrorWrong(
  state: CourseProgressState,
  itemId: string,
  now = Date.now(),
): CourseProgressState {
  return addError(state, itemId, now)
}

export function recordReviewCorrect(
  state: CourseProgressState,
  itemId: string,
  now = Date.now(),
): CourseProgressState {
  const items = { ...state.items }
  const prev = items[itemId]
  const nextBox = clampBox((prev?.box ?? 1) + 1)
  items[itemId] = {
    box: nextBox,
    dueAt: dueAfterBox(nextBox, now),
    correctCount: (prev?.correctCount ?? 0) + 1,
    wrongCount: prev?.wrongCount ?? 0,
    lastResult: 'correct',
  }
  return { ...state, items, updatedAt: now }
}

export function recordReviewWrong(
  state: CourseProgressState,
  itemId: string,
  now = Date.now(),
): CourseProgressState {
  return addError(state, itemId, now)
}

export function dueItems(state: CourseProgressState, now = Date.now()): string[] {
  const ids: string[] = []
  for (const unitId of state.completedUnitIds) {
    const unit = ALL_UNITS.find((u) => u.id === unitId)
    if (!unit) continue
    for (const item of unit.items ?? []) {
      const prog = state.items[item.id]
      if (!prog || prog.dueAt > now) continue
      // 盒子到顶且正确率足够高（平滑≥85%、样本≥4）视为掌握，退出到期复习，不再每 14 天重复到期。
      const total = prog.correctCount + prog.wrongCount
      if (prog.box >= 3 && total >= 4 && (prog.correctCount + 3) / (total + 4) >= 0.85) continue
      ids.push(item.id)
    }
  }
  return ids
}

/** 刚学过的回顾：已完成单元的词条（不要求 due）。 */
export function recentReviewItems(state: CourseProgressState, limit = 12): string[] {
  const ids: string[] = []
  for (const unitId of state.completedUnitIds) {
    const unit = ALL_UNITS.find((u) => u.id === unitId)
    if (!unit) continue
    for (const item of unit.items ?? []) ids.push(item.id)
  }
  return ids.slice(-limit)
}

export function saveWordsInProgress(
  state: CourseProgressState,
  progress: CourseWordsInProgress,
): CourseProgressState {
  return { ...state, inProgress: progress, updatedAt: Date.now() }
}

export function clearWordsInProgress(state: CourseProgressState): CourseProgressState {
  if (!state.inProgress) return state
  return { ...state, inProgress: null, updatedAt: Date.now() }
}

export function wordsInProgressFor(
  state: CourseProgressState,
  unitId: string,
): CourseWordsInProgress | null {
  const ip = state.inProgress
  if (!ip || ip.unitId !== unitId) return null
  return ip
}

export type CoursePathCta =
  | { kind: 'start'; label: '开始第一课'; unitId: string }
  | { kind: 'continue'; label: '继续学习'; unitId: string }
  | { kind: 'done'; label: '全部完成' }

export type CourseReinforceCta =
  | { kind: 'errors'; label: '先练错题'; count: number }
  | { kind: 'due'; label: '今日复习'; count: number }
  | { kind: 'recent'; label: '回顾刚才学过的' }

/** @deprecated 兼容旧测试：优先路径 CTA，否则巩固 */
export type CourseHomeCta = CoursePathCta | CourseReinforceCta

export function pathCta(
  state: CourseProgressState,
  courseId: CourseId = 'a1-path',
): CoursePathCta {
  const course = courseById(courseId)
  const cur = currentUnitId(state, courseId)
  if (cur) {
    const anyDone = state.completedUnitIds.some((id) => course.units.includes(id))
    if (!anyDone) return { kind: 'start', label: '开始第一课', unitId: cur }
    return { kind: 'continue', label: '继续学习', unitId: cur }
  }
  return { kind: 'done', label: '全部完成' }
}

export function reinforceCtas(state: CourseProgressState, now = Date.now()): CourseReinforceCta[] {
  const out: CourseReinforceCta[] = []
  const errs = unresolvedErrors(state)
  if (errs.length > 0) out.push({ kind: 'errors', label: '先练错题', count: errs.length })
  const due = dueItems(state, now)
  if (due.length > 0) out.push({ kind: 'due', label: '今日复习', count: due.length })
  if (hasCompletedWordsUnit(state) && due.length === 0) {
    out.push({ kind: 'recent', label: '回顾刚才学过的' })
  }
  return out
}

/** 兼容：有未完成课时返回路径 CTA；全部完成后返回巩固或 done */
export function homePrimaryCta(
  state: CourseProgressState,
  now = Date.now(),
  courseId: CourseId = 'a1-path',
): CourseHomeCta {
  const path = pathCta(state, courseId)
  if (path.kind !== 'done') return path
  const reinforce = reinforceCtas(state, now)
  if (reinforce[0]) return reinforce[0]
  return path
}

/** 是否至少完成过一课词课（回顾次要入口用）。 */
export function hasCompletedWordsUnit(state: CourseProgressState): boolean {
  return ALL_UNITS.some((u) => u.kind === 'words' && state.completedUnitIds.includes(u.id))
}

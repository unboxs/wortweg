/**
 * 教学卡自动朗读的判定。抽出来是为了单测：快速连翻时只朗读最终可见的那张，
 * 离开上一张要停掉未完成的语音，关掉自动朗读则不读。
 */

export interface TeachAutoplayInput {
  autoSpeak: boolean
  practice: boolean
  finished: boolean
  /** 翻页之后（或连翻结束时）当前可见的下标 */
  nextIndex: number
  poolLength: number
}

export interface TeachAutoplayDecision {
  /** 该朗读的下标；null 表示不朗读 */
  speakIndex: number | null
  /** 是否取消上一张尚未播完的语音，避免叠音 */
  stopPrevious: boolean
}

export function decideTeachAutoplay(input: TeachAutoplayInput): TeachAutoplayDecision {
  if (input.finished || input.nextIndex < 0 || input.nextIndex >= input.poolLength) {
    return { speakIndex: null, stopPrevious: true }
  }
  if (!input.autoSpeak || input.practice) {
    return { speakIndex: null, stopPrevious: true }
  }
  return { speakIndex: input.nextIndex, stopPrevious: true }
}

/**
 * 把一串快速的下标变化收成一次判定：只关心最终可见的那张（或是否已经结束会话）。
 */
export function autoplayAfterIndexBurst(input: {
  autoSpeak: boolean
  practice?: boolean
  poolLength: number
  steps: Array<{ index?: number; finished?: boolean }>
}): TeachAutoplayDecision {
  let index = 0
  let finished = false
  for (const step of input.steps) {
    if (step.finished) finished = true
    if (typeof step.index === 'number') index = step.index
  }
  return decideTeachAutoplay({
    autoSpeak: input.autoSpeak,
    practice: input.practice ?? false,
    finished,
    nextIndex: index,
    poolLength: input.poolLength,
  })
}

/**
 * 用显式目标下标跟上 Swiper 的 activeIndex（快速连翻时不会卡在 +1）。
 * increment 是 PR #21 的缺陷路径，仅供对照测试。
 */
export function resolveIndexAfterRapidSlides(input: {
  startIndex: number
  slideActiveIndices: number[]
  mode: 'increment' | 'explicit'
  poolLength: number
}): number {
  let idx = input.startIndex
  for (const active of input.slideActiveIndices) {
    if (active === idx) continue
    if (input.mode === 'increment') {
      idx = active > idx ? idx + 1 : Math.max(0, idx - 1)
    } else {
      idx = active
    }
  }
  if (idx >= input.poolLength) return Math.max(0, input.poolLength - 1)
  if (idx < 0) return 0
  return idx
}

export type TeachSwipeAction = { type: 'stay' } | { type: 'goto'; index: number } | { type: 'finish' }

/** Swiper onSlideChange 时该通知父级去哪一张。 */
export function teachSwipeAction(input: {
  activeIndex: number
  currentIndex: number
  syncingFromParent: boolean
}): TeachSwipeAction {
  if (input.syncingFromParent) return { type: 'stay' }
  if (input.activeIndex === input.currentIndex) return { type: 'stay' }
  return { type: 'goto', index: input.activeIndex }
}

/** 已在末卡再向前滑，结束会话。 */
export function teachLastCardFinishAction(isEnd: boolean, finishIntent: boolean): TeachSwipeAction {
  if (isEnd && finishIntent) return { type: 'finish' }
  return { type: 'stay' }
}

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

/**
 * Swiper onSlideChange 时该通知父级去哪一张。
 * 不能因为「父级正在 slideTo」就丢掉用户的下一次滑动：那个标志若没在
 * transitionEnd 清掉，连续的下一个/上一个都会被吞掉，既不改下标也不朗读。
 * 父级若已把 currentIndex 写成目标，activeIndex 相同则 stay，不会重复通知。
 */
export function teachSwipeAction(input: {
  activeIndex: number
  currentIndex: number
}): TeachSwipeAction {
  if (input.activeIndex === input.currentIndex) return { type: 'stay' }
  return { type: 'goto', index: input.activeIndex }
}

/** 已在末卡再向前滑，结束会话。 */
export function teachLastCardFinishAction(isEnd: boolean, finishIntent: boolean): TeachSwipeAction {
  if (isEnd && finishIntent) return { type: 'finish' }
  return { type: 'stay' }
}

export type TeachAutoplayEvent =
  | { type: 'change'; index: number }
  | { type: 'settle'; index: number }
  | { type: 'finish' }

export interface TeachAutoplaySessionResult {
  spoken: number[]
  stops: number
  finished: boolean
  lastStarted: number | null
}

/**
 * 模拟一串「下标变化 / 滑动停稳 / 结束会话」后的自动朗读。
 * settle 时如果这张还没开读（例如中间的 slideChange 被丢掉），必须补读；
 * 若已经在读同一张，则不要重头再读一遍。
 */
export function runTeachAutoplaySession(input: {
  autoSpeak: boolean
  practice?: boolean
  poolLength: number
  startIndex?: number
  events: TeachAutoplayEvent[]
}): TeachAutoplaySessionResult {
  const practice = input.practice ?? false
  let lastStarted: number | null = input.startIndex ?? null
  let finished = false
  const spoken: number[] = []
  let stops = 0

  const apply = (nextIndex: number, kind: 'change' | 'settle') => {
    const decision = decideTeachAutoplay({
      autoSpeak: input.autoSpeak,
      practice,
      finished,
      nextIndex,
      poolLength: input.poolLength,
    })
    if (decision.speakIndex == null) {
      if (decision.stopPrevious) {
        stops += 1
        lastStarted = null
      }
      return
    }
    if (kind === 'settle' && lastStarted === decision.speakIndex) return
    if (decision.stopPrevious) stops += 1
    lastStarted = decision.speakIndex
    spoken.push(decision.speakIndex)
  }

  for (const event of input.events) {
    if (event.type === 'finish') {
      finished = true
      stops += 1
      lastStarted = null
      continue
    }
    apply(event.index, event.type)
  }

  return { spoken, stops, finished, lastStarted }
}

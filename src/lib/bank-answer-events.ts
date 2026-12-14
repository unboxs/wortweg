/**
 * 背单词作答事件与质量判定：时间长不等于不会——答对但耗时/重播/删改多的
 * 是「吃力提取」，调度上不进档、次日再测；答错（含答得很快的假熟悉）走失败档。
 * 基线用用户自己历史的中位数（按词长分桶），避免拿绝对秒数误判长复合词。
 */

export const BANK_ANSWER_EVENTS_KEY = 'wortweg-bank-answer-events-v1'
const MAX_EVENTS = 500

export type AnswerQuality = 'fluent' | 'effortful' | 'fail'

export interface AnswerEvent {
  /** bankLearnedKey */
  key: string
  kind: string
  correct: boolean
  quality: AnswerQuality
  /** ms（听写从最后一次重播后起算，由调用方剪掉重播时长） */
  latencyMs: number
  firstKeyMs: number
  replays: number
  deletions: number
  at: number
}

type ReadStorage = Pick<Storage, 'getItem'>
type WriteStorage = Pick<Storage, 'setItem'>

function defaultStorage(): Storage | undefined {
  try {
    return typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : undefined
  } catch {
    return undefined
  }
}

export function loadAnswerEvents(storage?: ReadStorage): AnswerEvent[] {
  const s = storage ?? defaultStorage()
  if (!s) return []
  try {
    const raw = s.getItem(BANK_ANSWER_EVENTS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function appendAnswerEvent(
  event: AnswerEvent,
  storage?: WriteStorage & ReadStorage,
): AnswerEvent[] {
  const next = [...loadAnswerEvents(storage as ReadStorage | undefined), event].slice(-MAX_EVENTS)
  const s = storage ?? defaultStorage()
  try {
    s?.setItem(BANK_ANSWER_EVENTS_KEY, JSON.stringify(next))
  } catch {
    /* storage full/blocked: events are best-effort signals */
  }
  return next
}

export function lengthBucket(german: string): 'short' | 'mid' | 'long' {
  const head = german.replace(/^(?:der|die|das|ein|eine)\s+/i, '')
  const n = head.replace(/\s+/g, '').length
  if (n <= 6) return 'short'
  if (n <= 10) return 'mid'
  return 'long'
}

function median(values: number[]): number | undefined {
  if (values.length === 0) return undefined
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2)
}

/**
 * 个人基线：同词长桶内答对样本的中位数（样本 <20 时回退全部答对样本，
 * 仍不足则用全局先验 800ms + 350ms/字母）。
 */
export function baselineFor(
  german: string,
  events: readonly AnswerEvent[],
): { latencyMs: number; firstKeyMs: number } {
  const bucket = lengthBucket(german)
  const correct = events.filter((e) => e.correct)
  const inBucket = correct.filter((e) => lengthBucket(e.key.split('::').slice(1).join('::') || german) === bucket)
  const latencyPool = inBucket.length >= 20 ? inBucket : correct
  const latency = median(latencyPool.map((e) => e.latencyMs))
  const firstKey = median(latencyPool.map((e) => e.firstKeyMs))
  const headLen = german.replace(/^(?:der|die|das|ein|eine)\s+/i, '').replace(/\s+/g, '').length
  const fallbackLatency = 800 + 350 * Math.max(1, headLen)
  return {
    latencyMs: latency ?? fallbackLatency,
    firstKeyMs: firstKey ?? Math.round(fallbackLatency * 0.4),
  }
}

export interface RetentionStats {
  /** 与上次作答间隔 ≥20 小时的作答次数（真正的间隔再答） */
  returning: number
  /** 其中答对次数 */
  returningCorrect: number
  /** 全部答对作答中吃力作答占比 0-1 */
  effortfulShare: number
}

/** 间隔保持率：同词两次作答间隔 ≥20 小时才算一次再答，首答不计。 */
export function retentionStats(events: readonly AnswerEvent[]): RetentionStats {
  const sorted = [...events].sort((a, b) => a.at - b.at)
  const prevByKey = new Map<string, number>()
  let returning = 0
  let returningCorrect = 0
  let correct = 0
  let effortful = 0
  for (const e of sorted) {
    if (e.correct) {
      correct++
      if (e.quality === 'effortful') effortful++
    }
    const prev = prevByKey.get(e.key)
    if (prev !== undefined && e.at - prev >= 20 * 3600 * 1000) {
      returning++
      if (e.correct) returningCorrect++
    }
    prevByKey.set(e.key, e.at)
  }
  return {
    returning,
    returningCorrect,
    effortfulShare: correct > 0 ? effortful / correct : 0,
  }
}

export interface ClassifyInput {
  correct: boolean
  latencyMs: number
  firstKeyMs: number
  replays: number
  deletions: number
  baselineMs: number
  firstKeyBaselineMs: number
}

/** 答对但吃力（慢/重播/删改多）记 effortful；答错一律 fail（快答错即假熟悉，仍是 fail）。 */
export function classifyAnswer(input: ClassifyInput): AnswerQuality {
  if (!input.correct) return 'fail'
  const ratio = input.baselineMs > 0 ? input.latencyMs / input.baselineMs : 1
  const firstRatio = input.firstKeyBaselineMs > 0 ? input.firstKeyMs / input.firstKeyBaselineMs : 1
  if (ratio >= 1.8 || firstRatio >= 3 || input.replays >= 2 || input.deletions >= 3) return 'effortful'
  return 'fluent'
}

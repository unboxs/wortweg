/**
 * 复习调度模型（三选一，设置页切换）：
 * - ladder：固定阶梯 1/3/7/14/30 天（bank-path-review 的 stage 逻辑）；
 * - stability：FSRS 式稳定性模型——每词维护难度 D 与稳定性 S，
 *   按目标保持率（默认 90%）由遗忘曲线反解下次到期日；
 * - shadow：调度仍走阶梯，稳定性模型只在旁预测并记录事件，
 *   用真实作答验证预测误差后再切 stability。
 *
 * 遗忘曲线（Wozniak 幂律，FSRS 同族）：R(t) = (1 + t/(9S))^-1，t 为天数。
 * 成功提取时 S 增长，且在 R 越低（快忘时想起来）时涨幅越大（费力提取效应）；
 * 新词 S 先验按词长等特征修正，观测越多越偏向自身数据（经验贝叶斯收缩）。
 */
import type { SchedulerModel } from '../types'
import { lengthBucket } from './bank-answer-events'

export type { SchedulerModel }

export function schedulerModelOf(model: SchedulerModel | undefined): SchedulerModel {
  return model === 'stability' || model === 'shadow' ? model : 'ladder'
}

/** 目标保持率 90% 时的间隔 = S 天（9S·(1/0.9−1) = S）。 */
export const TARGET_RETENTION = 0.9
const MAX_STABILITY_DAYS = 180

export function recallProbability(elapsedDays: number, stabilityDays: number): number {
  if (stabilityDays <= 0) return 0
  const t = Math.max(0, elapsedDays)
  return 1 / (1 + t / (9 * stabilityDays))
}

/** 由目标保持率反解间隔（天，向上取整至少 1 天）。 */
export function intervalForRetention(stabilityDays: number, target = TARGET_RETENTION): number {
  const t = 9 * stabilityDays * (1 / Math.min(0.99, Math.max(0.5, target)) - 1)
  return Math.max(1, Math.ceil(t - 1e-9))
}

/** 新词稳定性先验：长词/抽象类词初始保持更差。 */
export function priorStability(german: string, categoryId?: string): number {
  let s = 1
  const bucket = lengthBucket(german)
  if (bucket === 'mid') s *= 0.9
  if (bucket === 'long') s *= 0.75
  if (categoryId === 'abstrakt') s *= 0.9
  return s
}

export interface WordStability {
  s: number
  d: number
}

const BASE_GROWTH: Record<number, number> = { 2: 1.15, 3: 1.6, 4: 2.2 }

/**
 * 更新稳定性/难度。grade：1=Again（答错）2=Hard（吃力答对）3=Good 4=Easy。
 * elapsedDays 为距上次成功的间隔（无历史时 0）。
 */
export function updateStability(
  prev: WordStability | undefined,
  grade: number,
  elapsedDays: number,
  german: string,
  categoryId?: string,
): WordStability {
  const s0 = prev?.s ?? priorStability(german, categoryId)
  const d0 = prev?.d ?? 5
  if (grade <= 1) {
    return { s: Math.max(0.4, s0 * 0.25), d: Math.min(10, d0 + 1.5) }
  }
  const r = recallProbability(elapsedDays, s0)
  const growth = (BASE_GROWTH[grade] ?? 1.6) * (1 + 0.8 * (1 - r))
  const difficultyDivisor = 0.8 + 0.04 * d0 // d=5 → 1.0；d 越大涨幅越小
  const s = Math.min(MAX_STABILITY_DAYS, Math.max(0.4, (s0 * growth) / difficultyDivisor))
  const d =
    grade === 2 ? Math.min(10, d0 + 0.7) : grade === 4 ? Math.max(1, d0 - 0.7) : d0
  return { s, d }
}

/** 质量信号 → FSRS grade：答错 1、吃力 2、流利 3、流利且远快于基线 4。 */
export function gradeForAnswer(quality: 'fluent' | 'effortful' | 'fail', latencyRatio: number): number {
  if (quality === 'fail') return 1
  if (quality === 'effortful') return 2
  return latencyRatio < 0.6 ? 4 : 3
}

/**
 * 词掌握分：不以单次通过定生死。
 * - 分项正确率：每个词在听/读/写/说各维度的平滑正确率（带先验收缩，样本少时不极端）；
 * - 记忆曲线：用调度稳定性 S 算保持率——距上次练习越久、S 越小，保持率越低；
 * - 达标（graduated）= 总样本够多、各技能都不差、且当前保持率仍高，才退出出题池；
 *   隔太久保持率掉回阈值下会自动复活重新出题。
 */
import { priorStability, recallProbability } from './bank-scheduler'
import { wordHeadKey } from './word-mastery'
import type { WordSkill, WordSkillStats } from './bank-answer-events'

export interface ReviewLike {
  learnedDay: Record<string, string>
  stageDay?: Record<string, number | string>
  stabS?: Record<string, number>
}

export interface WordMastery {
  head: string
  total: number
  correct: number
  /** 平滑后总正确率 */
  accuracy: number
  /** 已练技能里最弱一项的平滑正确率（样本 <2 的技能不参与） */
  minSkillAccuracy: number
  skillsPracticed: number
  /** 当前预估保持率：min(距上次练习的保持率, 30 天保持率) */
  retention: number
  stabilityDays: number
  /** 0~1 综合掌握分 */
  score: number
  graduated: boolean
}

const SKILLS: WordSkill[] = ['listen', 'read', 'write', 'speak']

/** 带先验收缩的正确率：先验均值 0.75、权重 4 次，样本少时向先验靠。 */
export function smoothedAccuracy(correct: number, total: number): number {
  return (correct + 3) / (total + 4)
}

function germanOfKey(key: string): string {
  const i = key.indexOf('::')
  return i >= 0 ? key.slice(i + 2) : key
}

function dayNumber(day: string): number {
  const [y, m, d] = day.split('-').map((n) => Number.parseInt(n, 10))
  return Math.floor(Date.UTC(y, (m ?? 1) - 1, d ?? 1) / 86_400_000)
}

interface HeadStability {
  s: number
  lastDay?: string
}

/** 按统一词形归并稳定性（背单词账本以分类键存，同一词可能有别名键，取最大 S 与最近练习日）。 */
export function stabilityByHead(review: ReviewLike): Map<string, HeadStability> {
  const out = new Map<string, HeadStability>()
  for (const [key, s] of Object.entries(review.stabS ?? {})) {
    const head = wordHeadKey(germanOfKey(key))
    if (!head) continue
    const lastDay = (review.stageDay?.[key] as string | undefined) ?? review.learnedDay[key]
    const prev = out.get(head)
    out.set(head, {
      s: prev ? Math.max(prev.s, s) : s,
      lastDay: prev?.lastDay && lastDay ? (prev.lastDay > lastDay ? prev.lastDay : lastDay) : (prev?.lastDay ?? lastDay),
    })
  }
  // 没有稳定性记录的词也补上最近练习日（供保持率计算），S 用先验在调用处处理。
  for (const [key, day] of Object.entries(review.learnedDay)) {
    const head = wordHeadKey(germanOfKey(key))
    if (!head || out.has(head)) continue
    out.set(head, { s: 0, lastDay: day })
  }
  return out
}

export function masteryForHead(
  head: string,
  stats: WordSkillStats,
  stabByHead: Map<string, HeadStability>,
  today?: string,
): WordMastery | null {
  const entry = stats[head]
  if (!entry) return null
  let total = 0
  let correct = 0
  let skillsPracticed = 0
  let minSkillAccuracy = 1
  for (const skill of SKILLS) {
    const [c, t] = entry[skill]
    total += t
    correct += c
    if (t > 0) skillsPracticed += 1
    if (t >= 2) minSkillAccuracy = Math.min(minSkillAccuracy, smoothedAccuracy(c, t))
  }
  if (total === 0) return null
  const accuracy = smoothedAccuracy(correct, total)
  if (minSkillAccuracy === 1) minSkillAccuracy = accuracy

  const stab = stabByHead.get(head)
  const stabilityDays = stab && stab.s > 0 ? stab.s : priorStability(head)
  const todayNum = dayNumber(today ?? new Date().toISOString().slice(0, 10))
  let elapsedDays = 30
  if (stab?.lastDay) elapsedDays = Math.max(0, todayNum - dayNumber(stab.lastDay))
  else if (entry.lastAt) elapsedDays = Math.max(0, Math.floor((Date.now() - entry.lastAt) / 86_400_000))
  const retention = Math.min(recallProbability(elapsedDays, stabilityDays), recallProbability(30, stabilityDays))

  const score = 0.65 * accuracy + 0.35 * retention
  const graduated =
    total >= 6 && skillsPracticed >= 2 && accuracy >= 0.88 && minSkillAccuracy >= 0.8 && retention >= 0.85
  return { head, total, correct, accuracy, minSkillAccuracy, skillsPracticed, retention, stabilityDays, score, graduated }
}

/** 已达标词形的集合（统一词形键），出题池据此过滤。 */
export function graduatedHeads(
  stats: WordSkillStats,
  review: ReviewLike,
  today?: string,
): Set<string> {
  const stabByHead = stabilityByHead(review)
  const out = new Set<string>()
  for (const head of Object.keys(stats)) {
    const m = masteryForHead(head, stats, stabByHead, today)
    if (m?.graduated) out.add(head)
  }
  return out
}

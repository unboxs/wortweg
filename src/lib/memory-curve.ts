/**
 * 记忆曲线可视化（纯计算）：R(t) = (1 + t/(9S))^-1，按稳定性 S 画保持率随天数衰减。
 * 组件只负责把这里的点映射到 SVG 坐标。
 */
import { intervalForRetention, recallProbability, TARGET_RETENTION } from './bank-scheduler'

export interface CurvePoint {
  day: number
  retention: number
}

export function curvePoints(stabilityDays: number, maxDays: number, steps = 60): CurvePoint[] {
  const points: CurvePoint[] = []
  for (let i = 0; i <= steps; i++) {
    const day = (maxDays * i) / steps
    points.push({ day, retention: recallProbability(day, stabilityDays) })
  }
  return points
}

/** 展示用横轴上限：至少 30 天，覆盖该 S 的到期间隔 1.6 倍，上限 180 天。 */
export function curveMaxDays(stabilityDays: number): number {
  const due = intervalForRetention(stabilityDays, TARGET_RETENTION)
  return Math.min(180, Math.max(30, Math.ceil(due * 1.6)))
}

export function medianOf(values: readonly number[]): number | undefined {
  if (values.length === 0) return undefined
  const sorted = [...values].filter((v) => Number.isFinite(v) && v > 0).sort((a, b) => a - b)
  if (sorted.length === 0) return undefined
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

/** 把曲线点映射成 SVG path（不含轴标签）。 */
export function curvePath(
  points: readonly CurvePoint[],
  plot: { x: number; y: number; w: number; h: number },
  maxDays: number,
): string {
  if (points.length === 0 || maxDays <= 0) return ''
  const px = (day: number) => plot.x + (day / maxDays) * plot.w
  const py = (r: number) => plot.y + (1 - r) * plot.h
  return points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${px(p.day).toFixed(1)},${py(p.retention).toFixed(1)}`)
    .join(' ')
}

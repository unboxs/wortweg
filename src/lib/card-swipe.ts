// 教学卡翻卡手势的判定常量与纯函数。
// 抽出来是为了能单测：距离阈值、速度阈值、轴向锁定、首/末卡阻力。

// 多小的移动算「还没决定方向」——避免手指轻点/微动就翻卡
export const SWIPE_LOCK_PX = 12
// 位移达到这个距离就足以翻卡（即使慢慢拖）
export const SWIPE_DISTANCE_PX = 64
// 或者速度达到这个值也翻卡（快速轻扫）
export const SWIPE_VELOCITY_PX_PER_MS = 0.45

export type SwipeAxis = 'horizontal' | 'vertical' | null
export type SwipeIntent = 'stay' | 'prev' | 'next' | 'finish' | 'resist'

// 轴向锁定：位移超过锁定阈值后，谁大听谁的。竖向赢就交给页面滚动。
export function swipeAxis(dx: number, dy: number): SwipeAxis {
  const ax = Math.abs(dx)
  const ay = Math.abs(dy)
  if (ax < SWIPE_LOCK_PX && ay < SWIPE_LOCK_PX) return null
  return ax > ay ? 'horizontal' : 'vertical'
}

// dx 右为正（卡片跟着手指走）；vx 单位 px/ms，同号约定。
export function swipeIntent(input: {
  dx: number
  vx: number
  axis: SwipeAxis
  isFirst: boolean
  isLast: boolean
}): SwipeIntent {
  const { dx, vx, axis, isFirst, isLast } = input
  // 竖向或未锁定：不翻卡
  if (axis !== 'horizontal') return 'stay'
  const far = Math.abs(dx) >= SWIPE_DISTANCE_PX
  const fast = Math.abs(vx) >= SWIPE_VELOCITY_PX_PER_MS
  // 既不够远也不够快：回弹
  if (!far && !fast) return 'stay'
  // 够远看位移方向；只靠速度翻卡时看速度符号（避免 dx 为 0 时误判）
  const wentRight = far ? dx > 0 : vx > 0
  if (wentRight) return isFirst ? 'resist' : 'prev'
  return isLast ? 'finish' : 'next'
}

// 拖动时的实时位移。首卡往右拉给阻力（橡皮筋），末卡往左不阻力（要能滑到读完）。
export function dragTranslateX(dx: number, isFirst: boolean): number {
  if (dx > 0 && isFirst) return dx * 0.32
  return dx
}

/**
 * 分页圆点的可视窗口计算。
 * 词表可能长达几十上百个，圆点必须始终保持在同一行内，
 * 所以只渲染当前索引附近的一小段，并在两端用省略号示意还有更多。
 */

export interface DotWindow {
  /** 要渲染的下标（升序） */
  indices: number[]
  /** 左侧是否还有被省略的圆点 */
  hasLeftEllipsis: boolean
  /** 右侧是否还有被省略的圆点 */
  hasRightEllipsis: boolean
}

/**
 * 围绕当前索引开一个窗口，最多 maxVisible 个圆点，当前点始终落在窗口内。
 * count <= maxVisible 时全部显示，没有省略号。
 */
export function visibleDotWindow(count: number, index: number, maxVisible: number): DotWindow {
  const safeCount = Math.max(0, Math.floor(count))
  const safeMax = Math.max(1, Math.floor(maxVisible))
  const clampedIndex = Math.min(Math.max(0, Math.floor(index)), Math.max(0, safeCount - 1))

  if (safeCount <= safeMax) {
    const indices = Array.from({ length: safeCount }, (_, i) => i)
    return { indices, hasLeftEllipsis: false, hasRightEllipsis: false }
  }

  // 窗口居中于当前索引，但夹在 [0, count - maxVisible] 内，保证不越界
  let start = clampedIndex - Math.floor(safeMax / 2)
  start = Math.min(Math.max(0, start), safeCount - safeMax)
  const end = start + safeMax

  const indices = Array.from({ length: safeMax }, (_, i) => start + i)
  return {
    indices,
    hasLeftEllipsis: start > 0,
    hasRightEllipsis: end < safeCount,
  }
}

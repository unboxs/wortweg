/** 教学翻卡：哪些工作可以留在手指拖动里，哪些必须等到停稳或空闲。 */

export type TeachSwipeWork =
  | 'prime'
  | 'unlock'
  | 'stop-audio'
  | 'set-index'
  | 'prefetch'
  | 'autoplay'
  | 'object-url'
  | 'idb'

/** 拖动/越过下一张时不要做 IndexedDB、预取、自动朗读或造 object URL。 */
export function mayRunDuringTeachSwipe(work: TeachSwipeWork): boolean {
  return work === 'prime' || work === 'unlock' || work === 'stop-audio' || work === 'set-index'
}

export function shouldStartTeachAutoplayAt(moment: 'slide-change' | 'touch-start' | 'settled' | 'idle'): boolean {
  return moment === 'settled' || moment === 'idle'
}

export function shouldPrefetchTeachAudioAt(moment: 'slide-change' | 'touch-start' | 'settled' | 'idle'): boolean {
  return moment === 'settled' || moment === 'idle'
}

export function teachCardRenderWindow(activeIndex: number, length: number, radius = 2): { from: number; to: number } {
  const from = Math.max(0, activeIndex - radius)
  const to = Math.min(length - 1, activeIndex + radius)
  return { from, to }
}

export function shouldRenderTeachCardMedia(index: number, activeIndex: number, radius = 2): boolean {
  if (lengthIsEmpty(index, activeIndex)) return false
  return Math.abs(index - activeIndex) <= radius
}

function lengthIsEmpty(index: number, activeIndex: number): boolean {
  return !Number.isFinite(index) || !Number.isFinite(activeIndex)
}

/** 把预取等重活放到停稳后的空闲时段，避免抢掉跟手动画。 */
export function scheduleTeachIdleWork(run: () => void): { method: 'idle' | 'timeout' } {
  const idle = (globalThis as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback
  if (typeof idle === 'function') {
    idle(() => run(), { timeout: 500 })
    return { method: 'idle' }
  }
  setTimeout(run, 0)
  return { method: 'timeout' }
}

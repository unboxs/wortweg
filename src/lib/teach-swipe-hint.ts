/** Desktop vs touch wording for teach-card swipe hints (t143u). */

export function prefersFinePointer(
  matchMedia: ((query: string) => { matches: boolean }) | undefined = typeof window !== 'undefined'
    ? window.matchMedia.bind(window)
    : undefined,
): boolean {
  if (!matchMedia) return false
  try {
    return matchMedia('(hover: hover) and (pointer: fine)').matches
  } catch {
    return false
  }
}

export function courseTeachSwipeHint(hasListen: boolean, finePointer?: boolean): string {
  const fine = finePointer ?? prefersFinePointer()
  if (fine) {
    return hasListen
      ? '拖动卡片或按 ← / → 翻卡。最后一张再向前，进入听一听。'
      : '拖动卡片或按 ← / → 翻卡。最后一张再向前，进入练习。'
  }
  return hasListen
    ? '左右滑动或 ← / → 翻卡。最后一张再向前滑，进入听一听。'
    : '左右滑动或 ← / → 翻卡。最后一张再向前滑，进入练习。'
}

export function studyTeachSwipeHint(finePointer?: boolean): string {
  const fine = finePointer ?? prefersFinePointer()
  if (fine) {
    return '拖动卡片或按 ← / → 翻卡。觉得记住了再切到「练习」。'
  }
  return '左右滑动或 ← / → 翻卡；S 朗读 D 慢速。觉得记住了再切到「练习」。'
}

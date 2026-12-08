/** Shared course question verdict / advance rules (t142u). */

export type CourseVerdictStatus = 'idle' | 'correct' | 'wrong'

export type CourseVerdictPair = {
  index: number
  status: CourseVerdictStatus
}

export function courseCorrectDelayMs(reducedMotion?: boolean): number {
  if (reducedMotion === true) return 200
  if (
    reducedMotion !== false &&
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return 200
  }
  return 800
}

/** Correct never shows a CTA. Wrong shows exactly 「继续」. */
export function courseVerdictCta(status: CourseVerdictStatus): null | '继续' {
  if (status === 'wrong') return '继续'
  return null
}

/** Index and status must idle together — never leave status=correct with a new index. */
export function advanceCourseVerdict(prev: CourseVerdictPair, nextIndex: number): CourseVerdictPair {
  return { index: nextIndex, status: 'idle' }
}

export function markCourseCorrect(prev: CourseVerdictPair): CourseVerdictPair {
  return { ...prev, status: 'correct' }
}

export function markCourseWrong(prev: CourseVerdictPair): CourseVerdictPair {
  return { ...prev, status: 'wrong' }
}

/** True if a paint would flash (status still judged after the item index moved). */
export function courseVerdictFlashBug(pair: CourseVerdictPair, renderedIndex: number): boolean {
  return pair.index !== renderedIndex && pair.status !== 'idle'
}

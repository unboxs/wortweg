/** 5-star performance score for one course run. 5 is满分. */
export function courseRunStars(input: { scored: number; missed: number }): number {
  const T = Math.max(0, input.scored)
  const M = Math.max(0, Math.min(input.missed, T))
  if (T === 0) return 5
  if (M === 0) return 5
  const accuracy = (T - M) / T
  if (accuracy >= 0.8) return 4
  if (accuracy >= 0.6) return 3
  if (accuracy >= 0.4) return 2
  return 1
}

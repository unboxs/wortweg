import { describe, expect, it } from 'vitest'
import { courseRunStars } from './course-stars'

describe('courseRunStars', () => {
  it('returns 5 when nothing was scored', () => {
    expect(courseRunStars({ scored: 0, missed: 0 })).toBe(5)
  })

  it('returns 5 when nothing was missed', () => {
    expect(courseRunStars({ scored: 10, missed: 0 })).toBe(5)
  })

  it('maps accuracy buckets', () => {
    expect(courseRunStars({ scored: 10, missed: 1 })).toBe(4) // 0.9
    expect(courseRunStars({ scored: 10, missed: 2 })).toBe(4) // 0.8
    expect(courseRunStars({ scored: 10, missed: 3 })).toBe(3) // 0.7
    expect(courseRunStars({ scored: 10, missed: 4 })).toBe(3) // 0.6
    expect(courseRunStars({ scored: 10, missed: 5 })).toBe(2) // 0.5
    expect(courseRunStars({ scored: 10, missed: 6 })).toBe(2) // 0.4
    expect(courseRunStars({ scored: 10, missed: 7 })).toBe(1) // 0.3
  })
})

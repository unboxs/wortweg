import { describe, it, expect } from 'vitest'
import { buildGardenLevels, GARDEN_LEVEL_IDS } from './gardenLevels'

describe('buildGardenLevels', () => {
  it('returns two garden levels with 10 valid MC questions each', () => {
    const levels = buildGardenLevels(42)
    expect(levels).toHaveLength(2)
    expect(levels.map((l) => l.id)).toEqual([...GARDEN_LEVEL_IDS])
    for (const level of levels) {
      expect(level.questions).toHaveLength(10)
      for (const q of level.questions) {
        expect(q.prompt.trim().length).toBeGreaterThan(0)
        expect(q.answer.trim().length).toBeGreaterThan(0)
        expect(q.options).toContain(q.answer)
        expect(q.options.length).toBe(4)
      }
    }
  })

  it('is deterministic for the same seed', () => {
    const a = buildGardenLevels(7)
    const b = buildGardenLevels(7)
    expect(a[0]?.questions[0]?.answer).toBe(b[0]?.questions[0]?.answer)
    expect(a[1]?.questions[3]?.options).toEqual(b[1]?.questions[3]?.options)
  })
})

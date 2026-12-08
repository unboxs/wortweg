import { describe, expect, it } from 'vitest'
import { numberToGerman } from './numbers'
import { NUMBER_COURSE_TASKS, numberCoursePlan, numberCoursePosition, numberWordMatch, numberWordMatchForValue } from './number-drill'

describe('number-drill matching', () => {
  it('accepts capitalized number words', () => {
    expect(numberWordMatch('Einundzwanzig', numberToGerman(21))).toBe(true)
    expect(numberWordMatchForValue('ZWEI', 2)).toBe(true)
    expect(numberWordMatch('drei', numberToGerman(4))).toBe(false)
  })

  it('keeps ae/oe/ue/ss flexibility', () => {
    expect(numberWordMatch('fuenf', 'fünf')).toBe(true)
  })
})

describe('number course plan (a1-skill-numbers listening-first)', () => {
  it('is a fixed 5 + 2 + 1 plan totalling 8', () => {
    const plan = numberCoursePlan()
    expect(plan.phases.map((p) => [p.drill, p.count])).toEqual([
      ['listen', 5],
      ['sequence', 2],
      ['spell', 1],
    ])
    expect(plan.total).toBe(8)
    expect(NUMBER_COURSE_TASKS).toBe(8)
  })

  it('requires at least 7 listening tasks (listen + sequence)', () => {
    const plan = numberCoursePlan()
    const listening = plan.phases
      .filter((p) => p.drill === 'listen' || p.drill === 'sequence')
      .reduce((n, p) => n + p.count, 0)
    expect(listening).toBeGreaterThanOrEqual(7)
    expect(plan.phases[0].drill).toBe('listen')
  })

  it('maps presented tasks to phases and indicator text', () => {
    expect(numberCoursePosition(0)).toMatchObject({ drill: 'listen', text: '听力 1/5' })
    expect(numberCoursePosition(2)).toMatchObject({ drill: 'listen', text: '听力 3/5' })
    expect(numberCoursePosition(4)).toMatchObject({ drill: 'listen', text: '听力 5/5' })
    expect(numberCoursePosition(5)).toMatchObject({ drill: 'sequence', text: '数字串 1/2' })
    expect(numberCoursePosition(6)).toMatchObject({ drill: 'sequence', text: '数字串 2/2' })
    expect(numberCoursePosition(7)).toMatchObject({ drill: 'spell', text: '写词 1/1' })
    // extra practice after 8 stays in the last phase
    expect(numberCoursePosition(12)).toMatchObject({ drill: 'spell', text: '写词 1/1' })
  })

  it('walks 8 scored tasks through exactly 5 listen, 2 sequence, 1 spell', () => {
    const counts: Record<string, number> = {}
    for (let i = 0; i < 8; i++) {
      const d = numberCoursePosition(i).drill
      counts[d] = (counts[d] ?? 0) + 1
    }
    expect(counts).toEqual({ listen: 5, sequence: 2, spell: 1 })
  })
})

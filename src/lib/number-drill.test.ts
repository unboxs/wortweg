import { describe, expect, it } from 'vitest'
import { numberToGerman } from './numbers'
import { numberWordMatch, numberWordMatchForValue } from './number-drill'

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

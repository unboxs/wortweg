import { describe, expect, it, vi } from 'vitest'
import { courseWrongHaptic, writeWrongHint } from './course-feedback'

describe('writeWrongHint', () => {
  it('flags case-only mistakes and noun capitalization', () => {
    expect(writeWrongHint('Haus', 'haus')).toBe(
      '大小写不对。正确写法是「Haus」。你写的是「haus」。德语名词要大写。',
    )
  })

  it('uses the Sie honorific line, not 名词要大写', () => {
    expect(writeWrongHint('Sie', 'sie')).toBe(
      '大小写不对。正确写法是「Sie」。你写的是「sie」。这是对人的尊称，要大写。',
    )
    expect(writeWrongHint('Sie', 'sie')).not.toContain('名词要大写')
  })

  it('flags a single typo', () => {
    expect(writeWrongHint('Hallo', 'Hallo')).toContain('不对')
    expect(writeWrongHint('Hallo', 'Hallp')).toBe(
      '差一个字母。正确写法是「Hallo」。你写的是「Hallp」。',
    )
  })

  it('falls back for larger mistakes', () => {
    expect(writeWrongHint('Guten Tag', 'Hi')).toBe(
      '不对。正确写法是「Guten Tag」。你写的是「Hi」。',
    )
  })
})

describe('courseWrongHaptic', () => {
  it('no-ops when vibrate is missing', () => {
    const prev = globalThis.navigator
    Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true })
    expect(() => courseWrongHaptic()).not.toThrow()
    Object.defineProperty(globalThis, 'navigator', { value: prev, configurable: true })
  })

  it('calls vibrate when available', () => {
    const vibrate = vi.fn()
    Object.defineProperty(globalThis, 'navigator', {
      value: { vibrate },
      configurable: true,
    })
    courseWrongHaptic()
    expect(vibrate).toHaveBeenCalledWith([40, 40, 80])
  })
})

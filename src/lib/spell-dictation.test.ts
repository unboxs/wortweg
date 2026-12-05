import { describe, expect, it } from 'vitest'
import {
  spellMatch,
  spellSpaceReplaysWhileTyping,
  spellable,
  toSpelling,
} from './spell-dictation'

describe('spell-dictation', () => {
  it('accepts spellable single words and rejects phrases', () => {
    expect(spellable({ german: 'der Apfel', zh: '苹果' })).toEqual({ word: 'Apfel', zh: '苹果' })
    expect(spellable({ german: 'zu Hause', zh: '在家' })).toBeNull()
    expect(spellable({ german: 'ab', zh: '离开' })).toBeNull()
  })

  it('matches case-insensitively with umlauts', () => {
    expect(spellMatch('apfel', 'Apfel')).toBe(true)
    expect(spellMatch('Aehre', 'Ähre')).toBe(true)
    expect(spellMatch('Haus', 'Maus')).toBe(false)
  })

  it('allows space replay while typing', () => {
    expect(spellSpaceReplaysWhileTyping('INPUT')).toBe(true)
    expect(toSpelling('aß').join(' ')).toContain('eszett')
  })
})

import { describe, expect, it } from 'vitest'
import { LETTER_CLIP_LETTERS, letterClipSrc } from './letter-audio'

describe('letterClipSrc', () => {
  it('covers all 30 letters', () => {
    expect(LETTER_CLIP_LETTERS).toHaveLength(30)
    for (const l of LETTER_CLIP_LETTERS) {
      expect(letterClipSrc(l)).toMatch(/^\/audio\/letters\/[a-z]+\.mp3$/)
    }
  })

  it('maps plain letters to their own file', () => {
    expect(letterClipSrc('a')).toBe('/audio/letters/a.mp3')
    expect(letterClipSrc('z')).toBe('/audio/letters/z.mp3')
  })

  it('lowercases uppercase letters', () => {
    expect(letterClipSrc('A')).toBe('/audio/letters/a.mp3')
    expect(letterClipSrc('Ä')).toBe('/audio/letters/ae.mp3')
    expect(letterClipSrc('Ö')).toBe('/audio/letters/oe.mp3')
    expect(letterClipSrc('Ü')).toBe('/audio/letters/ue.mp3')
  })

  it('keeps ß and maps umlauts to ascii names', () => {
    expect(letterClipSrc('ß')).toBe('/audio/letters/sz.mp3')
    expect(letterClipSrc('ä')).toBe('/audio/letters/ae.mp3')
    expect(letterClipSrc('ö')).toBe('/audio/letters/oe.mp3')
    expect(letterClipSrc('ü')).toBe('/audio/letters/ue.mp3')
  })

  it('returns null for characters without a clip', () => {
    expect(letterClipSrc('1')).toBeNull()
    expect(letterClipSrc('-')).toBeNull()
  })
})

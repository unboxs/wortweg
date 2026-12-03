import { describe, expect, it } from 'vitest'
import { transcribed } from './exercises'
import { shadowMatch } from './shadow'

describe('跟读比对不分大小写', () => {
  it('Zug、zug、ZUG 都算接近，别的词仍然不算', () => {
    expect(shadowMatch('Zug', 'zug')).toBe(true)
    expect(shadowMatch('Zug', 'ZUG')).toBe(true)
    expect(shadowMatch('Zug', 'Zug')).toBe(true)
    expect(shadowMatch('der Zug', 'zug')).toBe(true)
    expect(shadowMatch('Zug', 'Bahn')).toBe(false)
    expect(shadowMatch('der Punkt', 'Punkt')).toBe(true)
    expect(shadowMatch('der Punkt', 'Banane')).toBe(false)
  })

  it('变音和 ß 仍然宽松，只是大小写不参与', () => {
    expect(shadowMatch('Straße', 'strasse')).toBe(true)
    expect(shadowMatch('Straße', 'STRASSE')).toBe(true)
    expect(shadowMatch('Äpfel', 'AEPFEL')).toBe(true)
    expect(shadowMatch('Maß', 'MASS')).toBe(true)
  })

  it('打字评分仍然区分大小写', () => {
    expect(transcribed('Haus', 'Haus')).toBe(true)
    expect(transcribed('haus', 'Haus')).toBe(false)
    expect(transcribed('HAUS', 'Haus')).toBe(false)
    expect(transcribed('strasse', 'Straße')).toBe(false)
    expect(transcribed('Strasse', 'Straße')).toBe(true)
    expect(shadowMatch('Haus', 'haus')).toBe(true)
  })
})

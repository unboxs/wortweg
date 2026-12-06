import { describe, expect, it } from 'vitest'
import {
  characterForSpeaker,
  charactersFromSpeakers,
  coverCastLine,
} from './characters'

describe('characterForSpeaker', () => {
  it('maps 店员 by bakery/cafe scene', () => {
    expect(characterForSpeaker('店员', { sceneId: 'bakery' })).toMatchObject({
      kind: 'roster',
      character: { id: 'lea', displayName: 'Lea' },
    })
    expect(characterForSpeaker('店员', { sceneId: 'a1-scene-bakery' })).toMatchObject({
      kind: 'roster',
      character: { id: 'lea' },
    })
    expect(characterForSpeaker('店员', { sceneId: 'cafe' })).toMatchObject({
      kind: 'roster',
      character: { id: 'jonas', displayName: 'Jonas' },
    })
    expect(characterForSpeaker('店员', { sceneId: 'a1-scene-cafe' })).toMatchObject({
      kind: 'roster',
      character: { id: 'jonas' },
    })
    expect(characterForSpeaker('店员')).toMatchObject({ kind: 'roster', character: { id: 'lea' } })
  })

  it('maps known speakers and unknown fallback', () => {
    expect(characterForSpeaker('Anna')).toMatchObject({ kind: 'roster', character: { id: 'anna' } })
    expect(characterForSpeaker('旁白')).toMatchObject({ kind: 'roster', character: { id: 'narrator' } })
    expect(characterForSpeaker('')).toMatchObject({ kind: 'roster', character: { id: 'narrator' } })
    expect(characterForSpeaker('Otto')).toEqual({ kind: 'fallback', label: 'Otto', initial: 'O' })
  })
})

describe('coverCastLine', () => {
  it('lists unique roster order', () => {
    const chars = charactersFromSpeakers(['旁白', 'Ben', 'Anna', 'Anna', 'Max'])
    expect(chars.map((c) => c.id)).toEqual(['anna', 'ben', 'max'])
    expect(coverCastLine(chars)).toBe('这一课会见到 Anna、Ben 和 Max。')
  })
})

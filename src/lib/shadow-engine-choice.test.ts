import { describe, expect, it } from 'vitest'
import {
  SHADOW_ENGINE_KEY,
  normalizeShadowEngine,
  readShadowEngine,
  saveShadowEngine,
} from './shadow-engine-choice'

describe('shadow engine choice', () => {
  it('defaults to local recognition when nothing is saved', () => {
    expect(normalizeShadowEngine(null)).toBe('local')
    expect(normalizeShadowEngine('local')).toBe('local')
    expect(readShadowEngine(() => null)).toBe('local')
  })

  it('remembers cloud when saved', () => {
    expect(normalizeShadowEngine('cloud')).toBe('cloud')
    expect(readShadowEngine(() => 'cloud')).toBe('cloud')
  })

  it('invalid saved values fall back to local', () => {
    expect(normalizeShadowEngine('gibberish')).toBe('local')
    expect(readShadowEngine(() => 'gibberish')).toBe('local')
  })

  it('storage failures do not break the dialog', () => {
    expect(readShadowEngine(() => { throw new Error('blocked') })).toBe('local')
    expect(() => saveShadowEngine('cloud', () => { throw new Error('blocked') })).not.toThrow()
  })

  it('saves under the agreed key', () => {
    expect(SHADOW_ENGINE_KEY).toBe('wortweg.shadow.engine')
    let saved = ''
    saveShadowEngine('cloud', (value) => {
      saved = value
    })
    expect(saved).toBe('cloud')
  })
})

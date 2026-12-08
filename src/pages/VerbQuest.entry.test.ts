import { describe, it, expect } from 'vitest'
import { PRONOUNS, VERBS } from '../data/verbQuest'
import { conjugateForm } from '../lib/verbQuest/conjugate'
import { buildGardenLevels } from '../lib/verbQuest/gardenLevels'

describe('verbQuest wiring', () => {
  it('loads pronouns and verbs', () => {
    expect(PRONOUNS.length).toBeGreaterThan(0)
    expect(VERBS.length).toBeGreaterThan(0)
  })

  it('conjugates kommen + ich → komme', () => {
    const kommen = VERBS.find((v) => v.infinitive === 'kommen')
    expect(kommen).toBeDefined()
    expect(conjugateForm(kommen!, 'ich')).toBe('komme')
  })

  it('buildGardenLevels(1) returns 2 levels', () => {
    expect(buildGardenLevels(1)).toHaveLength(2)
  })
})

import { beforeEach, describe, expect, it } from 'vitest'
import { A1_COURSE, A1_UNITS } from '../data/courses/a1-path'
import {
  addError,
  completeUnit,
  COURSE_PROGRESS_KEY,
  currentUnitId,
  dueAfterBox,
  dueItems,
  emptyProgress,
  homePrimaryCta,
  isUnitUnlocked,
  loadCourseProgress,
  recordReviewCorrect,
  resolveErrorCorrect,
  saveCourseProgress,
  unresolvedErrors,
} from './course-progress'

describe('course sequential unlock', () => {
  it('unlocks only the first unit initially', () => {
    const s = emptyProgress()
    expect(isUnitUnlocked(s, 'a1-01-greetings')).toBe(true)
    expect(isUnitUnlocked(s, 'a1-02-courtesy')).toBe(false)
    expect(currentUnitId(s)).toBe('a1-01-greetings')
  })

  it('unlocks unit N+1 after completing unit N', () => {
    let s = emptyProgress()
    s = completeUnit(s, 'a1-01-greetings', 1_000)
    expect(s.completedUnitIds).toContain('a1-01-greetings')
    expect(isUnitUnlocked(s, 'a1-02-courtesy')).toBe(true)
    expect(isUnitUnlocked(s, 'a1-03-pronouns')).toBe(false)
    expect(currentUnitId(s)).toBe('a1-02-courtesy')
  })

  it('does not complete a locked unit', () => {
    const s = completeUnit(emptyProgress(), 'a1-03-pronouns', 1_000)
    expect(s.completedUnitIds).toEqual([])
  })
})

describe('course SRS', () => {
  it('puts completed unit items into box 1 with +1 day due', () => {
    const now = 1_700_000_000_000
    const s = completeUnit(emptyProgress(), 'a1-01-greetings', now)
    const hallo = s.items['hallo']
    expect(hallo.box).toBe(1)
    expect(hallo.dueAt).toBe(dueAfterBox(1, now))
    expect(dueItems(s, now)).toEqual([])
    expect(dueItems(s, hallo.dueAt)).toContain('hallo')
  })

  it('promotes box on correct review and demotes on wrong', () => {
    const now = 1_700_000_000_000
    let s = completeUnit(emptyProgress(), 'a1-01-greetings', now)
    s = recordReviewCorrect(s, 'hallo', now + 10)
    expect(s.items.hallo.box).toBe(2)
    expect(s.items.hallo.dueAt).toBe(dueAfterBox(2, now + 10))
    s = addError(s, 'hallo', now + 20)
    expect(s.items.hallo.box).toBe(1)
    expect(s.items.hallo.dueAt).toBe(now + 20)
    expect(unresolvedErrors(s).some((e) => e.itemId === 'hallo')).toBe(true)
  })
})

describe('error book', () => {
  it('adds unresolved errors and resolves on correct practice', () => {
    let s = completeUnit(emptyProgress(), 'a1-01-greetings', 100)
    s = addError(s, 'hallo', 200)
    expect(unresolvedErrors(s)).toHaveLength(1)
    s = resolveErrorCorrect(s, 'hallo', 300)
    expect(unresolvedErrors(s)).toHaveLength(0)
    expect(s.errors.find((e) => e.itemId === 'hallo')?.unresolved).toBe(false)
    expect(s.items.hallo.box).toBe(2)
  })

  it('persists to the dedicated localStorage key', () => {
    localStorage.clear()
    let s = completeUnit(emptyProgress(), 'a1-01-greetings', 100)
    s = addError(s, 'tschuess', 200)
    saveCourseProgress(s)
    const raw = localStorage.getItem(COURSE_PROGRESS_KEY)
    expect(raw).toBeTruthy()
    expect(raw).not.toContain('wortweg-storage')
    const loaded = loadCourseProgress()
    expect(loaded.completedUnitIds).toEqual(['a1-01-greetings'])
    expect(unresolvedErrors(loaded)[0].itemId).toBe('tschuess')
  })
})

describe('home CTA priority', () => {
  it('prefers errors, then due, then recent, then start', () => {
    expect(homePrimaryCta(emptyProgress()).kind).toBe('start')
    let s = completeUnit(emptyProgress(), 'a1-01-greetings', 100)
    expect(homePrimaryCta(s, 100).kind).toBe('recent')
    s = addError(s, 'hallo', 150)
    expect(homePrimaryCta(s, 150).kind).toBe('errors')
    s = resolveErrorCorrect(s, 'hallo', 160)
    // force due
    s = {
      ...s,
      items: { ...s.items, hallo: { ...s.items.hallo, dueAt: 50 } },
    }
    expect(homePrimaryCta(s, 200).kind).toBe('due')
  })

  it('covers all six unit ids from course meta', () => {
    expect(A1_COURSE.units).toEqual(A1_UNITS.map((u) => u.id))
    expect(A1_UNITS).toHaveLength(6)
  })
})

beforeEach(() => {
  localStorage.clear()
})

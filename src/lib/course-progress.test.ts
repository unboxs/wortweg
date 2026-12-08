import { beforeEach, describe, expect, it } from 'vitest'
import { A1_COURSE, A1_UNITS } from '../data/courses/a1-path'
import {
  addError,
  clearWordsInProgress,
  completeUnit,
  COURSE_PROGRESS_KEY,
  currentUnitId,
  dueAfterBox,
  dueItems,
  emptyProgress,
  hasCompletedWordsUnit,
  homePrimaryCta,
  isUnitCompleted,
  isUnitUnlocked,
  loadCourseProgress,
  pathCta,
  recordReviewCorrect,
  reinforceCtas,
  resolveErrorCorrect,
  saveCourseProgress,
  saveWordsInProgress,
  unresolvedErrors,
  wordsInProgressFor,
  recordUnitStars,
  unitStarsFor,
} from './course-progress'

describe('course sequential unlock (15 mixed units)', () => {
  it('unlocks only the first unit initially; completed stay replayable', () => {
    const s = emptyProgress()
    expect(isUnitUnlocked(s, 'a1-01-greetings')).toBe(true)
    expect(isUnitUnlocked(s, 'a1-02-courtesy')).toBe(false)
    expect(isUnitUnlocked(s, 'a1-scene-greeting')).toBe(false)
    expect(currentUnitId(s)).toBe('a1-01-greetings')
  })

  it('migrates old six word completions into the new path', () => {
    let s = emptyProgress()
    for (const id of [
      'a1-01-greetings',
      'a1-02-courtesy',
      'a1-03-pronouns',
      'a1-04-questions',
      'a1-05-particles',
      'a1-06-time',
    ]) {
      // force-complete as if old path finished them (may skip unlock for inserted units)
      s = {
        ...s,
        completedUnitIds: [...s.completedUnitIds, id],
      }
      s = completeUnit(s, id, 1000)
    }
    expect(isUnitCompleted(s, 'a1-01-greetings')).toBe(true)
    expect(isUnitCompleted(s, 'a1-06-time')).toBe(true)
    // inserted scene after courtesy is first incomplete
    expect(currentUnitId(s)).toBe('a1-scene-greeting')
    expect(isUnitUnlocked(s, 'a1-scene-greeting')).toBe(true)
    // later completed word unit remains replayable even though earlier insert is incomplete
    expect(isUnitUnlocked(s, 'a1-03-pronouns')).toBe(true)
    expect(isUnitUnlocked(s, 'a1-skill-spell')).toBe(false)
    expect(homePrimaryCta(s, 1000).kind).toBe('continue')
    expect(homePrimaryCta(s, 1000)).toMatchObject({ unitId: 'a1-scene-greeting' })
  })

  it('unlocks unit N only after every earlier unit is complete', () => {
    let s = emptyProgress()
    s = completeUnit(s, 'a1-01-greetings', 1_000)
    expect(isUnitUnlocked(s, 'a1-02-courtesy')).toBe(true)
    expect(isUnitUnlocked(s, 'a1-scene-greeting')).toBe(false)
    s = completeUnit(s, 'a1-02-courtesy', 2_000)
    expect(currentUnitId(s)).toBe('a1-scene-greeting')
    expect(isUnitUnlocked(s, 'a1-scene-greeting')).toBe(true)
  })
})

describe('course SRS', () => {
  it('puts completed word-unit items into box 1 with +1 day due', () => {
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
    s = addError(s, 'hallo', now + 20)
    expect(s.items.hallo.box).toBe(1)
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
  })

  it('persists to the dedicated localStorage key', () => {
    localStorage.clear()
    let s = completeUnit(emptyProgress(), 'a1-01-greetings', 100)
    s = addError(s, 'tschuess', 200)
    saveCourseProgress(s)
    const loaded = loadCourseProgress()
    expect(loaded.completedUnitIds).toEqual(['a1-01-greetings'])
    expect(unresolvedErrors(loaded)[0].itemId).toBe('tschuess')
    expect(localStorage.getItem(COURSE_PROGRESS_KEY)).toBeTruthy()
  })
})

describe('home CTA priority', () => {
  it('keeps path CTA even when errors or due exist', () => {
    expect(pathCta(emptyProgress()).kind).toBe('start')
    let s = completeUnit(emptyProgress(), 'a1-01-greetings', 100)
    expect(pathCta(s).kind).toBe('continue')
    expect(hasCompletedWordsUnit(s)).toBe(true)
    s = addError(s, 'hallo', 150)
    expect(pathCta(s).kind).toBe('continue')
    expect(reinforceCtas(s, 150).some((c) => c.kind === 'errors')).toBe(true)
    // homePrimaryCta still returns path when incomplete units remain
    expect(homePrimaryCta(s, 150).kind).toBe('continue')
    s = resolveErrorCorrect(s, 'hallo', 160)
    s = {
      ...s,
      items: { ...s.items, hallo: { ...s.items.hallo, dueAt: 50 } },
    }
    expect(pathCta(s).kind).toBe('continue')
    expect(reinforceCtas(s, 200).some((c) => c.kind === 'due')).toBe(true)
  })

  it('saves and restores words in-progress, clears on complete', () => {
    let s = emptyProgress()
    s = saveWordsInProgress(s, {
      unitId: 'a1-01-greetings',
      step: 'teach',
      teachIdx: 3,
      practiceIdx: 0,
      practiceItems: [{ kind: 'read', itemId: 'hallo' }],
    })
    saveCourseProgress(s)
    const loaded = loadCourseProgress()
    expect(wordsInProgressFor(loaded, 'a1-01-greetings')?.teachIdx).toBe(3)
    expect(wordsInProgressFor(loaded, 'a1-02-courtesy')).toBeNull()
    s = completeUnit(loaded, 'a1-01-greetings', 100)
    expect(s.inProgress).toBeNull()
    s = saveWordsInProgress(emptyProgress(), {
      unitId: 'a1-01-greetings',
      step: 'practice',
      teachIdx: 7,
      practiceIdx: 2,
      practiceItems: [],
    })
    s = clearWordsInProgress(s)
    expect(s.inProgress).toBeNull()
  })

  it('covers twenty-four units in locked order', () => {
    expect(A1_COURSE.units).toHaveLength(24)
    expect(A1_UNITS).toHaveLength(24)
    expect(A1_COURSE.units).toEqual(A1_UNITS.map((u) => u.id))
    expect(A1_UNITS.map((u) => u.kind)).toEqual([
      'words',
      'words',
      'scene',
      'words',
      'words',
      'scene',
      'words',
      'words',
      'skill-spell',
      'skill-numbers',
      'practice-match',
      'practice-sentences',
      'scene',
      'scene',
      'scene',
      'words',
      'words',
      'scene',
      'words',
      'words',
      'words',
      'scene',
      'words',
      'practice-sentences',
    ])
  })
})

beforeEach(() => {
  localStorage.clear()
})

describe('unitStars best-of', () => {
  it('keeps the higher score on replay', () => {
    let s = emptyProgress()
    s = recordUnitStars(s, 'a1-u1', 3)
    expect(unitStarsFor(s, 'a1-u1')).toBe(3)
    s = recordUnitStars(s, 'a1-u1', 5)
    expect(unitStarsFor(s, 'a1-u1')).toBe(5)
    s = recordUnitStars(s, 'a1-u1', 2)
    expect(unitStarsFor(s, 'a1-u1')).toBe(5)
  })

  it('returns null when unset', () => {
    expect(unitStarsFor(emptyProgress(), 'a1-u1')).toBeNull()
  })
})

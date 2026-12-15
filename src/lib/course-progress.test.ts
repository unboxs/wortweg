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


function firstItemId(unitId: string = 'a1-01-greetings'): string {
  const unit = A1_UNITS.find((u) => u.id === unitId)
  const id = unit?.items?.[0]?.id
  if (!id) throw new Error('missing item for ' + unitId)
  return id
}

const ITEM_UNIT = 'a1-01-greetings'

function completeWords(unitId: string, now = Date.now()) {
  let s = emptyProgress(now)
  s = { ...s, unlockAll: true }
  return completeUnit(s, unitId, now)
}


describe('course sequential unlock (15 mixed units)', () => {
  it('unlocks only the first unit initially; completed stay replayable', () => {
    const s = emptyProgress()
    // 字母听写已后移为选修：开局当前课是 L1-1，选修课未到其位置不解锁
    expect(isUnitUnlocked(s, 'a1-skill-spell')).toBe(false)
    expect(isUnitUnlocked(s, 'pd-a1-l1-1')).toBe(true)
    expect(isUnitUnlocked(s, 'pd-a1-l1-2')).toBe(false)
    expect(currentUnitId(s)).toBe('pd-a1-l1-1')
  })

  it('elective spell unit does not block later units once its prerequisites are done', () => {
    let s = emptyProgress()
    for (const id of A1_COURSE.units) {
      if (id === 'a1-skill-spell') break
      s = completeUnit(s, id, 1000)
    }
    // 选修课到位可进入；不做它，下一节必修课同样解锁、当前推荐也是下一节必修
    expect(isUnitUnlocked(s, 'a1-skill-spell')).toBe(true)
    expect(isUnitCompleted(s, 'a1-skill-spell')).toBe(false)
    expect(isUnitUnlocked(s, 'pd-a1-l2-1')).toBe(true)
    expect(currentUnitId(s)).toBe('pd-a1-l2-1')
  })

  it('treats early Passwort completions and advances current unit', () => {
    let s = emptyProgress()
    for (const id of [
      'a1-skill-spell',
      'pd-a1-l1-1',
      'pd-a1-l1-2',
      'pd-a1-l1-3',
      'pd-a1-l1-4',
      'pd-a1-l1-5',
      'pd-a1-l1-6',
    ]) {
      s = {
        ...s,
        completedUnitIds: [...s.completedUnitIds, id],
      }
      s = completeUnit(s, id, 1000)
    }
    expect(isUnitCompleted(s, 'a1-skill-spell')).toBe(true)
    expect(isUnitCompleted(s, 'pd-a1-l1-1')).toBe(true)
    expect(isUnitCompleted(s, 'pd-a1-l1-6')).toBe(true)
    expect(currentUnitId(s)).toBe('pd-a1-l1-7')
    expect(isUnitUnlocked(s, 'pd-a1-l1-7')).toBe(true)
    expect(isUnitUnlocked(s, 'pd-a1-l1-3')).toBe(true)
    expect(isUnitUnlocked(s, 'a1-skill-spell')).toBe(true)
    expect(homePrimaryCta(s, 1000).kind).toBe('continue')
    expect(homePrimaryCta(s, 1000)).toMatchObject({ unitId: 'pd-a1-l1-7' })
  })

  it('unlocks unit N only after every earlier unit is complete', () => {
    let s = emptyProgress()
    s = completeUnit(s, 'a1-skill-spell', 500)
    expect(isUnitUnlocked(s, 'pd-a1-l1-1')).toBe(true)
    expect(isUnitUnlocked(s, 'pd-a1-l1-2')).toBe(false)
    s = completeUnit(s, 'pd-a1-l1-1', 1_000)
    expect(isUnitUnlocked(s, 'pd-a1-l1-2')).toBe(true)
    expect(isUnitUnlocked(s, 'pd-a1-l1-3')).toBe(false)
    s = completeUnit(s, 'pd-a1-l1-2', 2_000)
    expect(currentUnitId(s)).toBe('pd-a1-l1-3')
    expect(isUnitUnlocked(s, 'pd-a1-l1-3')).toBe(true)
  })
})

describe('course SRS', () => {
  it('puts completed word-unit items into box 1 with +1 day due', () => {
    const now = 1_700_000_000_000
    const s = completeWords(ITEM_UNIT, now)
    const hallo = s.items[firstItemId(ITEM_UNIT)]
    expect(hallo.box).toBe(1)
    expect(hallo.dueAt).toBe(dueAfterBox(1, now))
    expect(dueItems(s, now)).toEqual([])
    expect(dueItems(s, hallo.dueAt)).toContain(firstItemId(ITEM_UNIT))
  })

  it('promotes box on correct review and demotes on wrong', () => {
    const now = 1_700_000_000_000
    let s = completeWords(ITEM_UNIT, now)
    s = recordReviewCorrect(s, firstItemId(ITEM_UNIT), now + 10)
    expect(s.items[firstItemId(ITEM_UNIT)].box).toBe(2)
    s = addError(s, firstItemId(ITEM_UNIT), now + 20)
    expect(s.items[firstItemId(ITEM_UNIT)].box).toBe(1)
    expect(unresolvedErrors(s).some((e) => e.itemId === firstItemId(ITEM_UNIT))).toBe(true)
  })
})

describe('error book', () => {
  it('adds unresolved errors and resolves on correct practice', () => {
    let s = completeWords(ITEM_UNIT, 100)
    s = addError(s, firstItemId(ITEM_UNIT), 200)
    expect(unresolvedErrors(s)).toHaveLength(1)
    s = resolveErrorCorrect(s, firstItemId(ITEM_UNIT), 300)
    expect(unresolvedErrors(s)).toHaveLength(0)
  })

  it('persists to the dedicated localStorage key', () => {
    localStorage.clear()
    let s = completeWords(ITEM_UNIT, 100)
    s = addError(s, firstItemId(ITEM_UNIT), 200)
    saveCourseProgress(s)
    const loaded = loadCourseProgress()
    expect(loaded.completedUnitIds).toEqual([ITEM_UNIT])
    expect(unresolvedErrors(loaded)[0].itemId).toBe(firstItemId(ITEM_UNIT))
    expect(localStorage.getItem(COURSE_PROGRESS_KEY)).toBeTruthy()
  })
})

describe('home CTA priority', () => {
  it('keeps path CTA even when errors or due exist', () => {
    expect(pathCta(emptyProgress()).kind).toBe('start')
    let s = completeWords(ITEM_UNIT, 100)
    expect(pathCta(s).kind).toBe('continue')
    expect(hasCompletedWordsUnit(s)).toBe(true)
    s = addError(s, firstItemId(ITEM_UNIT), 150)
    expect(pathCta(s).kind).toBe('continue')
    expect(reinforceCtas(s, 150).some((c) => c.kind === 'errors')).toBe(true)
    // homePrimaryCta still returns path when incomplete units remain
    expect(homePrimaryCta(s, 150).kind).toBe('continue')
    s = resolveErrorCorrect(s, firstItemId(ITEM_UNIT), 160)
    s = {
      ...s,
      items: { ...s.items, [firstItemId(ITEM_UNIT)]: { ...s.items[firstItemId(ITEM_UNIT)], dueAt: 50 } },
    }
    expect(pathCta(s).kind).toBe('continue')
    expect(reinforceCtas(s, 200).some((c) => c.kind === 'due')).toBe(true)
  })

  it('saves and restores words in-progress, clears on complete', () => {
    let s = emptyProgress()
    s = completeUnit(s, 'a1-skill-spell', 50)
    s = saveWordsInProgress(s, {
      unitId: 'pd-a1-l1-1',
      step: 'teach',
      teachIdx: 3,
      practiceIdx: 0,
      practiceItems: [{ kind: 'read', itemId: firstItemId(ITEM_UNIT) }],
    })
    saveCourseProgress(s)
    const loaded = loadCourseProgress()
    expect(wordsInProgressFor(loaded, 'pd-a1-l1-1')?.teachIdx).toBe(3)
    expect(wordsInProgressFor(loaded, 'pd-a1-l1-2')).toBeNull()
    s = completeUnit(loaded, 'pd-a1-l1-1', 100)
    expect(s.inProgress).toBeNull()
    s = saveWordsInProgress(emptyProgress(), {
      unitId: 'pd-a1-l1-1',
      step: 'practice',
      teachIdx: 7,
      practiceIdx: 2,
      practiceItems: [],
    })
    s = clearWordsInProgress(s)
    expect(s.inProgress).toBeNull()
  })

  it('covers full Passwort spine units with Passwort spine plus thematic words', () => {
    expect(A1_COURSE.units).toHaveLength(209)
    expect(A1_UNITS).toHaveLength(209)
    expect(A1_COURSE.units).toEqual(A1_UNITS.map((u) => u.id))
    expect(A1_UNITS.map((u) => u.kind).filter((k) => k === 'words')).toHaveLength(196)
    expect(A1_UNITS[0].id).toBe('pd-a1-l1-1')
    expect(A1_UNITS[1].id).toBe('pd-a1-l1-2')
    expect(A1_UNITS.find((u) => u.id === 'a1-skill-spell')?.elective).toBe(true)
    expect(A1_COURSE.units.indexOf('a1-skill-spell')).toBeGreaterThan(A1_COURSE.units.indexOf('a1-practice-sentences'))
    expect(A1_COURSE.units).toContain('pd-a1-l1-3')
    expect(A1_COURSE.units).toContain('a1-01-greetings')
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

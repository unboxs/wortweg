import { describe, it, expect, beforeEach } from 'vitest'
import type { BankPathChapter, BankPathWord } from './bank-path-order'
import {
  BANK_PATH_REVIEW_STORAGE_KEY,
  BANK_PATH_COMPLETED_STORAGE_KEY,
  addCalendarDays,
  reviewDueDay,
  isReviewDue,
  loadBankPathReview,
  saveBankPathReview,
  clearBankPathReview,
  markPathWordLearned,
  markPathWordFailed,
  ensureReviewMigration,
  loadCompletedChapters,
  markChapterCompleted,
  currentChapterNumber,
  planBankPathChapters,
  sessionWordsForChapter,
  bankPathWordKeys,
  expandBankPathLearnedKeys,
  type BankPathReviewState,
} from './bank-path-review'


class MemoryStorage {
  private map = new Map<string, string>()
  getItem(k: string): string | null {
    return this.map.get(k) ?? null
  }
  setItem(k: string, v: string): void {
    this.map.set(k, v)
  }
  removeItem(k: string): void {
    this.map.delete(k)
  }
  get length(): number {
    return this.map.size
  }
}

function makeWord(key: string, orderIndex: number): BankPathWord {
  return { key, categoryId: 'cat', german: key, zh: key, orderIndex }
}

function makeChapters(): BankPathChapter[] {
  return [
    { chapter: 1, newWords: [makeWord('jetzt', 0), makeWord('und', 1)] },
    { chapter: 2, newWords: [makeWord('aber', 2), makeWord('noch', 3)] },
    { chapter: 3, newWords: [makeWord('sehr', 4), makeWord('schon', 5)] },
  ]
}

let storage: MemoryStorage

describe('day math', () => {
  it('learned 2026-12-01 is due 2026-12-14, not due 12-13', () => {
    expect(reviewDueDay('2026-12-01')).toBe('2026-12-14')
    expect(isReviewDue('2026-12-01', '2026-12-13')).toBe(false)
    expect(isReviewDue('2026-12-01', '2026-12-14')).toBe(true)
    expect(isReviewDue('2026-12-01', '2026-12-20')).toBe(true)
  })

  it('addCalendarDays handles month/year boundaries', () => {
    expect(addCalendarDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addCalendarDays('2026-01-31', 13)).toBe('2026-02-13')
  })
})

describe('bank-path-review', () => {
  beforeEach(() => {
    storage = new MemoryStorage()
  })

  it('markPathWordLearned sets learnedDay and clears retry/assignment', () => {
    markPathWordFailed('jetzt', storage)
    const state = markPathWordLearned('jetzt', '2026-12-01', storage)
    expect(state.learnedDay['jetzt']).toBe('2026-12-01')
    expect(state.immediateRetry?.['jetzt']).toBeUndefined()
    expect(state.assignedChapter?.['jetzt']).toBeUndefined()
    expect(loadBankPathReview(storage).learnedDay['jetzt']).toBe('2026-12-01')
  })

  it('markPathWordFailed removes learnedDay and sets immediateRetry', () => {
    markPathWordLearned('jetzt', '2026-12-01', storage)
    const state = markPathWordFailed('jetzt', storage)
    expect(state.learnedDay['jetzt']).toBeUndefined()
    expect(state.immediateRetry?.['jetzt']).toBe(true)
  })

  it('Jetzt: learned day 1, ladder due next day (1/3/7/14/30), inserted in a later chapter then', () => {
    const chapters = makeChapters()
    const learned = new Set(['jetzt'])
    const review = markPathWordLearned('jetzt', '2026-12-01', storage)

    const early = planBankPathChapters({
      chapters,
      learned,
      review,
      today: '2026-12-01',
      completedChapters: new Set(),
    })
    expect(early.plans.flatMap((p) => p.reviewWords.map((w) => w.key))).not.toContain('jetzt')

    const due = planBankPathChapters({
      chapters,
      learned,
      review,
      today: '2026-12-02',
      completedChapters: new Set(),
    })
    const ch2 = due.plans.find((p) => p.chapter === 2)!
    expect(ch2.reviewWords.map((w) => w.key)).toContain('jetzt')
    expect(ch2.reviewWords[0].review).toBe(true)
    expect(due.review.assignedChapter?.['jetzt']).toBe(2)
  })

  it('successful review reschedules learnedDay; not immediately due again', () => {
    const chapters = makeChapters()
    const learned = new Set(['jetzt'])
    let review = markPathWordLearned('jetzt', '2026-12-01', storage)
    review = markPathWordLearned('jetzt', '2026-12-14', storage)
    expect(review.learnedDay['jetzt']).toBe('2026-12-14')
    const { plans } = planBankPathChapters({
      chapters,
      learned,
      review,
      today: '2026-12-14',
      completedChapters: new Set(),
    })
    expect(plans.flatMap((p) => p.reviewWords.map((w) => w.key))).not.toContain('jetzt')
  })

  it('failed word reappears in next later chapter without waiting', () => {
    const chapters = makeChapters()
    const learned = new Set(['jetzt'])
    const review = markPathWordFailed('jetzt', storage)
    const { plans } = planBankPathChapters({
      chapters,
      learned,
      review,
      today: '2026-12-02',
      completedChapters: new Set(),
    })
    const ch2 = plans.find((p) => p.chapter === 2)!
    expect(ch2.reviewWords.map((w) => w.key)).toContain('jetzt')
  })

  it('caps 20 reviews per chapter and overflows to later chapters, never drops', () => {
    const many: BankPathWord[] = Array.from({ length: 45 }, (_, i) =>
      makeWord(`w${i}`, i),
    )
    const chapters: BankPathChapter[] = [
      { chapter: 1, newWords: many },
      { chapter: 2, newWords: [makeWord('x', 100)] },
      { chapter: 3, newWords: [makeWord('y', 101)] },
      { chapter: 4, newWords: [makeWord('z', 102)] },
    ]
    const learned = new Set(many.map((w) => w.key))
    const review: BankPathReviewState = { learnedDay: {} }
    for (const w of many) review.learnedDay[w.key] = '2026-11-01'
    const { plans } = planBankPathChapters({
      chapters,
      learned,
      review,
      today: '2026-12-01',
      completedChapters: new Set(),
    })
    const counts = plans.map((p) => p.reviewWords.length)
    expect(counts[0]).toBe(0) // chapter 1 is original chapter for all
    expect(counts[1]).toBe(20)
    expect(counts[2]).toBe(20)
    expect(counts[3]).toBe(5)
    expect(plans.flatMap((p) => p.reviewWords).length).toBe(45)
  })

  it('migration uses migratedAt as day 1; not inserted same day', () => {
    const chapters = makeChapters()
    const state = ensureReviewMigration(['jetzt', 'und'], '2026-12-01', storage)
    expect(state.migratedAt).toBe('2026-12-01')
    expect(state.learnedDay['jetzt']).toBe('2026-12-01')
    const { plans } = planBankPathChapters({
      chapters,
      learned: new Set(['jetzt', 'und']),
      review: state,
      today: '2026-12-01',
      completedChapters: new Set(),
    })
    expect(plans.flatMap((p) => p.reviewWords)).toHaveLength(0)
    // On day 14 they appear.
    const later = planBankPathChapters({
      chapters,
      learned: new Set(['jetzt', 'und']),
      review: state,
      today: '2026-12-14',
      completedChapters: new Set(),
    })
    expect(later.plans.flatMap((p) => p.reviewWords.map((w) => w.key))).toEqual(
      expect.arrayContaining(['jetzt', 'und']),
    )
  })

  it('clearBankPathReview empties storage', () => {
    saveBankPathReview({ learnedDay: { jetzt: '2026-12-01' } }, storage)
    markChapterCompleted(1, storage)
    expect(storage.getItem(BANK_PATH_REVIEW_STORAGE_KEY)).not.toBeNull()
    expect(storage.getItem(BANK_PATH_COMPLETED_STORAGE_KEY)).not.toBeNull()
    clearBankPathReview(storage)
    expect(storage.getItem(BANK_PATH_REVIEW_STORAGE_KEY)).toBeNull()
    expect(storage.getItem(BANK_PATH_COMPLETED_STORAGE_KEY)).toBeNull()
    expect(loadBankPathReview(storage)).toEqual({ learnedDay: {} })
  })

  it('a key is never duplicated across two incomplete chapters', () => {
    const chapters = makeChapters()
    const learned = new Set(['jetzt', 'und', 'aber', 'noch'])
    const review: BankPathReviewState = { learnedDay: {} }
    for (const k of learned) review.learnedDay[k] = '2026-11-01'
    const { plans } = planBankPathChapters({
      chapters,
      learned,
      review,
      today: '2026-12-01',
      completedChapters: new Set(),
    })
    const all = plans.flatMap((p) => p.reviewWords.map((w) => w.key))
    expect(new Set(all).size).toBe(all.length)
  })

  it('words assigned to a completed chapter are reassigned forward', () => {
    const chapters = makeChapters()
    const learned = new Set(['jetzt'])
    const review = markPathWordLearned('jetzt', '2026-11-01', storage)
    const { plans } = planBankPathChapters({
      chapters,
      learned,
      review,
      today: '2026-12-01',
      completedChapters: new Set([2]),
    })
    const ch2 = plans.find((p) => p.chapter === 2)!
    const ch3 = plans.find((p) => p.chapter === 3)!
    expect(ch2.reviewWords.map((w) => w.key)).not.toContain('jetzt')
    expect(ch3.reviewWords.map((w) => w.key)).toContain('jetzt')
  })

  it('sessionWordsForChapter: new words first, then reviews', () => {
    const chapters = makeChapters()
    const learned = new Set(['jetzt'])
    const review = markPathWordLearned('jetzt', '2026-11-01', storage)
    const { plans } = planBankPathChapters({
      chapters,
      learned,
      review,
      today: '2026-12-01',
      completedChapters: new Set(),
    })
    const ch2 = plans.find((p) => p.chapter === 2)!
    const words = sessionWordsForChapter(ch2)
    expect(words.map((w) => w.key)).toEqual(['aber', 'noch', 'jetzt'])
    expect(words[2].review).toBe(true)
    expect(words[0].review).toBeUndefined()
  })

  it('currentChapterNumber / markChapterCompleted basics', () => {
    expect(currentChapterNumber(3, new Set())).toBe(1)
    expect(currentChapterNumber(3, new Set([1]))).toBe(2)
    expect(currentChapterNumber(3, new Set([1, 2, 3]))).toBe(3)
    const set = markChapterCompleted(2, storage)
    expect(set.has(2)).toBe(true)
    expect(loadCompletedChapters(storage).has(2)).toBe(true)
    expect(loadCompletedChapters(storage).has(1)).toBe(false)
  })
})

describe('bank-path-review alias keys', () => {
  beforeEach(() => {
    storage = new MemoryStorage()
  })

  const aliasChapters = (): BankPathChapter[] => [
    {
      chapter: 1,
      newWords: [{ ...makeWord('bitte', 0), aliasKeys: ['jcalpha::die Bitte'] }],
    },
    { chapter: 2, newWords: [makeWord('aber', 1)] },
    { chapter: 3, newWords: [makeWord('noch', 2)] },
  ]

  it('bankPathWordKeys treats missing/empty aliasKeys as [key]', () => {
    expect(bankPathWordKeys(makeWord('jetzt', 0))).toEqual(['jetzt'])
    expect(bankPathWordKeys({ ...makeWord('jetzt', 0), aliasKeys: [] })).toEqual(['jetzt'])
    expect(bankPathWordKeys({ ...makeWord('bitte', 0), aliasKeys: ['a1::Bitte'] })).toEqual([
      'bitte',
      'a1::Bitte',
    ])
  })

  it('expandBankPathLearnedKeys returns canonical + aliases for a matching key', () => {
    const chapters = aliasChapters()
    expect(expandBankPathLearnedKeys('jcalpha::die Bitte', chapters)).toEqual([
      'bitte',
      'jcalpha::die Bitte',
    ])
    expect(expandBankPathLearnedKeys('bitte', chapters)).toEqual([
      'bitte',
      'jcalpha::die Bitte',
    ])
    // Unknown key falls back to itself.
    expect(expandBankPathLearnedKeys('nope', chapters)).toEqual(['nope'])
  })

  it('learned only under alias key counts as learned', () => {
    const chapters = aliasChapters()
    const learned = new Set(['jcalpha::die Bitte'])
    const review: BankPathReviewState = {
      learnedDay: { 'jcalpha::die Bitte': '2026-11-01' },
    }
    // Not due yet.
    const early = planBankPathChapters({
      chapters,
      learned,
      review,
      today: '2026-11-10',
      completedChapters: new Set(),
    })
    expect(early.plans.flatMap((p) => p.reviewWords.map((w) => w.key))).not.toContain('bitte')

    // Due on learnedDay + 13.
    const due = planBankPathChapters({
      chapters,
      learned,
      review,
      today: '2026-11-14',
      completedChapters: new Set(),
    })
    const ch2 = due.plans.find((p) => p.chapter === 2)!
    expect(ch2.reviewWords.map((w) => w.key)).toContain('bitte')
    expect(due.review.assignedChapter?.['bitte']).toBe(2)
  })

  it('alias-only learned word cools from migratedAt, not inserted on migration day, inserted day 14', () => {
    const chapters = aliasChapters()
    // migratedAt already exists from a previous release; no learnedDay anywhere.
    const review: BankPathReviewState = {
      learnedDay: {},
      migratedAt: '2026-12-01',
    }
    const learned = new Set(['jcalpha::die Bitte'])

    // Migration day: must NOT be inserted.
    const day1 = planBankPathChapters({
      chapters,
      learned,
      review,
      today: '2026-12-01',
      completedChapters: new Set(),
    })
    expect(day1.plans.flatMap((p) => p.reviewWords)).toHaveLength(0)

    // Day 13: still cooling.
    const day13 = planBankPathChapters({
      chapters,
      learned,
      review,
      today: '2026-12-13',
      completedChapters: new Set(),
    })
    expect(day13.plans.flatMap((p) => p.reviewWords.map((w) => w.key))).not.toContain('bitte')

    // Day 14: inserted into a later chapter.
    const day14 = planBankPathChapters({
      chapters,
      learned,
      review,
      today: '2026-12-14',
      completedChapters: new Set(),
    })
    const ch2 = day14.plans.find((p) => p.chapter === 2)!
    expect(ch2.reviewWords.map((w) => w.key)).toContain('bitte')
  })

  it('failure clears alias cooling so it does not look learned again', () => {
    const chapters = aliasChapters()
    // Learned via alias, still cooling (not due on 12-02).
    saveBankPathReview(
      { learnedDay: { 'jcalpha::die Bitte': '2026-12-01' } },
      storage,
    )
    const review = markPathWordFailed('bitte', storage, ['jcalpha::die Bitte'])
    expect(review.learnedDay['bitte']).toBeUndefined()
    expect(review.learnedDay['jcalpha::die Bitte']).toBeUndefined()
    expect(review.immediateRetry?.['bitte']).toBe(true)

    // Even though `learned` still contains the alias key, the word must resurface
    // immediately (immediate retry) rather than staying hidden by alias cooling.
    const { plans } = planBankPathChapters({
      chapters,
      learned: new Set(['jcalpha::die Bitte']),
      review,
      today: '2026-12-02',
      completedChapters: new Set(),
    })
    const ch2 = plans.find((p) => p.chapter === 2)!
    expect(ch2.reviewWords.map((w) => w.key)).toContain('bitte')
  })

  it('markPathWordLearned clears alias retry and assignment', () => {
    saveBankPathReview(
      {
        learnedDay: {},
        immediateRetry: { 'jcalpha::die Bitte': true },
        assignedChapter: { 'jcalpha::die Bitte': 2 },
      },
      storage,
    )
    const review = markPathWordLearned('bitte', '2026-12-05', storage, ['jcalpha::die Bitte'])
    expect(review.learnedDay['bitte']).toBe('2026-12-05')
    expect(review.immediateRetry?.['jcalpha::die Bitte']).toBeUndefined()
    expect(review.assignedChapter?.['jcalpha::die Bitte']).toBeUndefined()
    expect(review.immediateRetry).toBeUndefined()
    expect(review.assignedChapter).toBeUndefined()
  })

  it('immediateRetry set on an alias triggers immediate resurfacing', () => {
    const chapters = aliasChapters()
    const review: BankPathReviewState = {
      learnedDay: {},
      immediateRetry: { 'jcalpha::die Bitte': true },
    }
    const { plans } = planBankPathChapters({
      chapters,
      learned: new Set(['jcalpha::die Bitte']),
      review,
      today: '2026-12-02',
      completedChapters: new Set(),
    })
    const ch2 = plans.find((p) => p.chapter === 2)!
    expect(ch2.reviewWords.map((w) => w.key)).toContain('bitte')
  })

  it('assignedChapter stored on an alias is honoured and not duplicated', () => {
    const chapters = aliasChapters()
    const review: BankPathReviewState = {
      learnedDay: { 'jcalpha::die Bitte': '2026-11-01' },
      assignedChapter: { 'jcalpha::die Bitte': 3 },
    }
    const { plans } = planBankPathChapters({
      chapters,
      learned: new Set(['jcalpha::die Bitte']),
      review,
      today: '2026-12-01',
      completedChapters: new Set(),
    })
    const ch2 = plans.find((p) => p.chapter === 2)!
    const ch3 = plans.find((p) => p.chapter === 3)!
    expect(ch2.reviewWords.map((w) => w.key)).not.toContain('bitte')
    expect(ch3.reviewWords.map((w) => w.key)).toContain('bitte')
    const all = plans.flatMap((p) => p.reviewWords.map((w) => w.key))
    expect(new Set(all).size).toBe(all.length)
  })
})

import { describe, expect, it } from 'vitest'
import type { BankPathChapter, BankPathWord } from './bank-path-order'
import {
  dueReviewWords,
  ensureReviewMigration,
  loadBankPathReview,
  markPathWordFailed,
  markPathWordLearned,
  mondayOfDay,
  planBankPathChapters,
  resolveNextDueDay,
  reviewPoolWords,
  type BankPathReviewState,
} from './bank-path-review'
import { buildSingleRetryStep } from './bank-vocab-learn'
import type { BankWordRef } from './bank-vocab-round'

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
  return { key, categoryId: 'cat', german: key, zh: `释义-${key}`, orderIndex }
}

function makeChapters(): BankPathChapter[] {
  return [
    { chapter: 1, newWords: [makeWord('jetzt', 0), makeWord('und', 1)] },
    { chapter: 2, newWords: [makeWord('aber', 2), makeWord('noch', 3)] },
  ]
}

describe('阶梯重温 1/3/7/14/30', () => {
  it('学过进入 stage 0 次日到期，同日重复答对不跳档', () => {
    const storage = new MemoryStorage()
    let s = markPathWordLearned('jetzt', '2026-12-01', storage)
    expect(s.stage?.['jetzt']).toBe(0)
    expect(s.nextDueDay?.['jetzt']).toBe('2026-12-02')
    s = markPathWordLearned('jetzt', '2026-12-01', storage)
    s = markPathWordLearned('jetzt', '2026-12-01', storage)
    expect(s.stage?.['jetzt']).toBe(0)
    expect(s.nextDueDay?.['jetzt']).toBe('2026-12-02')
  })

  it('次日通过进 stage 1（+3 天），逐档推进，过完 30 天档稳固不再到期', () => {
    const storage = new MemoryStorage()
    markPathWordLearned('jetzt', '2026-12-01', storage)
    let s = markPathWordLearned('jetzt', '2026-12-02', storage)
    expect(s.stage?.['jetzt']).toBe(1)
    expect(s.nextDueDay?.['jetzt']).toBe('2026-12-05')
    s = markPathWordLearned('jetzt', '2026-12-05', storage)
    expect(s.nextDueDay?.['jetzt']).toBe('2026-12-12')
    s = markPathWordLearned('jetzt', '2026-12-12', storage)
    expect(s.nextDueDay?.['jetzt']).toBe('2026-12-26')
    s = markPathWordLearned('jetzt', '2026-12-26', storage)
    expect(s.nextDueDay?.['jetzt']).toBe('2027-01-25')
    s = markPathWordLearned('jetzt', '2027-01-25', storage)
    expect(s.stage?.['jetzt']).toBe(5)
    expect(s.nextDueDay?.['jetzt']).toBeUndefined()
    expect(resolveNextDueDay(s, ['jetzt'])).toBeUndefined()
  })

  it('吃力答对不进档、次日到期；次日流利通过才进档', () => {
    const storage = new MemoryStorage()
    markPathWordLearned('jetzt', '2026-12-01', storage) // stage 0, due 12-02
    let s = markPathWordLearned('jetzt', '2026-12-02', storage, undefined, 'effortful')
    expect(s.stage?.['jetzt']).toBe(0)
    expect(s.nextDueDay?.['jetzt']).toBe('2026-12-03')
    // 次日再流利答对：stageDay 是 12-02，12-03 已是新的一天，进一档
    s = markPathWordLearned('jetzt', '2026-12-03', storage, undefined, 'fluent')
    expect(s.stage?.['jetzt']).toBe(1)
    expect(s.nextDueDay?.['jetzt']).toBe('2026-12-06')
  })

  it('稳固词吃力答对不复活到期', () => {
    const storage = new MemoryStorage()
    markPathWordLearned('jetzt', '2026-12-01', storage)
    markPathWordLearned('jetzt', '2026-12-02', storage)
    markPathWordLearned('jetzt', '2026-12-05', storage)
    markPathWordLearned('jetzt', '2026-12-12', storage)
    markPathWordLearned('jetzt', '2026-12-26', storage)
    const s = markPathWordLearned('jetzt', '2027-01-25', storage) // stage 5 stable
    expect(s.stage?.['jetzt']).toBe(5)
    const s2 = markPathWordLearned('jetzt', '2027-03-01', storage, undefined, 'effortful')
    expect(s2.stage?.['jetzt']).toBe(5)
    expect(s2.nextDueDay?.['jetzt']).toBeUndefined()
  })

  it('答错清档位与到期日，并置立即重试', () => {
    const storage = new MemoryStorage()
    markPathWordLearned('jetzt', '2026-12-01', storage)
    const s = markPathWordFailed('jetzt', storage)
    expect(s.stage?.['jetzt']).toBeUndefined()
    expect(s.nextDueDay?.['jetzt']).toBeUndefined()
    expect(s.learnedDay['jetzt']).toBeUndefined()
    expect(s.immediateRetry?.['jetzt']).toBe(true)
  })

  it('迁移旧词进 14 天档；无档位旧记录保持 +13 到期', () => {
    const storage = new MemoryStorage()
    const migrated = ensureReviewMigration(['jetzt'], '2026-12-01', storage)
    expect(migrated.stage?.['jetzt']).toBe(3)
    expect(migrated.nextDueDay?.['jetzt']).toBe('2026-12-14')

    const legacy: BankPathReviewState = { learnedDay: { jetzt: '2026-12-01' } }
    expect(resolveNextDueDay(legacy, ['jetzt'])).toBe('2026-12-14')
  })

  it('dueReviewWords 只挑到期（或立即重试）词，按到期日排序并限量', () => {
    const storage = new MemoryStorage()
    markPathWordLearned('jetzt', '2026-12-01', storage) // 到期 12-02
    markPathWordLearned('und', '2026-11-20', storage) // 到期 11-21
    markPathWordLearned('aber', '2026-12-05', storage) // 到期 12-06，未到期
    const review = markPathWordFailed('noch', storage) // 立即重试
    const due = dueReviewWords({
      chapters: makeChapters(),
      learned: new Set(['jetzt', 'und', 'aber']),
      review,
      today: '2026-12-02',
    })
    expect(due.map((w) => w.key)).toEqual(['noch', 'und', 'jetzt'])
    const limited = dueReviewWords({
      chapters: makeChapters(),
      learned: new Set(['jetzt', 'und', 'aber']),
      review,
      today: '2026-12-02',
      limit: 2,
    })
    expect(limited.map((w) => w.key)).toEqual(['noch', 'und'])
  })

  it('章节计划按阶梯到期插入：次日到期、12-01 当天不插', () => {
    const storage = new MemoryStorage()
    const review = markPathWordLearned('jetzt', '2026-12-01', storage)
    const learned = new Set(['jetzt'])
    const sameDay = planBankPathChapters({
      chapters: makeChapters(),
      learned,
      review,
      today: '2026-12-01',
      completedChapters: new Set(),
    })
    expect(sameDay.plans.find((p) => p.chapter === 2)!.reviewWords.map((w) => w.key)).toEqual([])
    const nextDay = planBankPathChapters({
      chapters: makeChapters(),
      learned,
      review,
      today: '2026-12-02',
      completedChapters: new Set(),
    })
    expect(nextDay.plans.find((p) => p.chapter === 2)!.reviewWords.map((w) => w.key)).toContain('jetzt')
  })
})

describe('跨章复习池模式', () => {
  it('mondayOfDay: 周一为本周起点', () => {
    expect(mondayOfDay('2026-12-07')).toBe('2026-12-07') // Monday
    expect(mondayOfDay('2026-12-06')).toBe('2026-11-30') // Sunday -> previous Monday
    expect(mondayOfDay('2026-12-02')).toBe('2026-11-30')
  })

  it('lastWeek 只含上周一至上周日成功过的词；all 含全部已学', () => {
    const storage = new MemoryStorage()
    // 上周三（2026-12-02）学过 jetzt；上周日 und；本周一（12-07）aber 不入上周池
    markPathWordLearned('jetzt', '2026-12-02', storage)
    markPathWordLearned('und', '2026-12-06', storage)
    markPathWordLearned('aber', '2026-12-07', storage)
    const review = loadBankPathReview(storage)
    const learned = new Set(['jetzt', 'und', 'aber'])
    const lastWeek = reviewPoolWords({
      chapters: makeChapters(),
      learned,
      review,
      today: '2026-12-07',
      mode: 'lastWeek',
    })
    // 按成功日倒序：und (12-06) 在 jetzt (12-02) 前
    expect(lastWeek.map((w) => w.key)).toEqual(['und', 'jetzt'])
    const all = reviewPoolWords({
      chapters: makeChapters(),
      learned,
      review,
      today: '2026-12-07',
      mode: 'all',
    })
    expect(all.map((w) => w.key)).toEqual(['jetzt', 'und', 'aber'])
  })
})

describe('调度模型切换（shadow / stability）', () => {
  it('shadow：到期仍走阶梯（次日），同时旁路记录稳定性', () => {
    const storage = new MemoryStorage()
    const s = markPathWordLearned('jetzt', '2026-12-01', storage, undefined, 'fluent', 'shadow', 3)
    expect(s.stage?.['jetzt']).toBe(0)
    expect(s.nextDueDay?.['jetzt']).toBe('2026-12-02')
    expect(s.stabS?.['jetzt']).toBeGreaterThan(1)
    expect(s.stabD?.['jetzt']).toBe(5)
  })

  it('stability：到期由稳定性反解（首学 S=1.6 → +2 天），同日重复答对不重复涨', () => {
    const storage = new MemoryStorage()
    let s = markPathWordLearned('jetzt', '2026-12-01', storage, undefined, 'fluent', 'stability', 3)
    expect(s.stabS?.['jetzt']).toBeCloseTo(1.6)
    expect(s.nextDueDay?.['jetzt']).toBe('2026-12-03')
    s = markPathWordLearned('jetzt', '2026-12-01', storage, undefined, 'fluent', 'stability', 3)
    expect(s.stabS?.['jetzt']).toBeCloseTo(1.6)
    expect(s.nextDueDay?.['jetzt']).toBe('2026-12-03')
  })

  it('stability 答错清稳定性并回落次日重试池', () => {
    const storage = new MemoryStorage()
    markPathWordLearned('jetzt', '2026-12-01', storage, undefined, 'fluent', 'stability', 3)
    const s = markPathWordFailed('jetzt', storage)
    expect(s.stabS?.['jetzt']).toBeUndefined()
    expect(s.nextDueDay?.['jetzt']).toBeUndefined()
    expect(s.immediateRetry?.['jetzt']).toBe(true)
  })
})

describe('错题重试步', () => {
  const words: BankWordRef[] = [
    { key: 'd::Apfel', categoryId: 'd', german: 'Apfel', zh: '苹果' },
    { key: 'd::Brot', categoryId: 'd', german: 'Brot', zh: '面包' },
    { key: 'd::Milch', categoryId: 'd', german: 'Milch', zh: '牛奶' },
    { key: 'd::Käse', categoryId: 'd', german: 'Käse', zh: '奶酪' },
  ]

  it('换题型重试同一词，干扰项含池内其他释义', () => {
    const afterDictation = buildSingleRetryStep(words[0], words, 'dictation', () => 0.3)
    expect(afterDictation.kind).toBe('cloze')
    if (afterDictation.kind !== 'match') expect(afterDictation.word.key).toBe('d::Apfel')

    const afterCloze = buildSingleRetryStep(words[0], words, 'cloze', () => 0.3)
    expect(afterCloze.kind).toBe('translate-mc')
    if (afterCloze.kind === 'translate-mc') {
      expect(afterCloze.optionsZh).toContain('苹果')
      expect(afterCloze.optionsZh.length).toBeLessThanOrEqual(4)
    }

    const afterMc = buildSingleRetryStep(words[1], words, 'translate-mc', () => 0.3)
    expect(afterMc.kind).toBe('dictation')
    if (afterMc.kind === 'dictation') {
      expect(afterMc.optionsZh).toContain('面包')
      expect(afterMc.answerDe).toBe('Brot')
    }
  })
})

import { describe, expect, it } from 'vitest'
import {
  appendAnswerEvent,
  loadWordSkillStats,
  type AnswerEvent,
  type WordSkillStats,
} from './bank-answer-events'
import { graduatedHeads, masteryForHead, smoothedAccuracy, stabilityByHead } from './word-mastery-score'
import { dueItems, emptyProgress } from './course-progress'

function fakeStorage() {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    setItem: (k: string, v: string) => {
      m.set(k, String(v))
    },
    removeItem: (k: string) => {
      m.delete(k)
    },
  }
}

const ev = (key: string, kind: string, correct: boolean, at = Date.parse('2026-01-01T00:00:00Z')): AnswerEvent => ({
  key,
  kind,
  correct,
  quality: correct ? 'fluent' : 'fail',
  latencyMs: 100,
  firstKeyMs: 50,
  replays: 0,
  deletions: 0,
  at,
})

const stats = (over: Partial<WordSkillStats[string]>): WordSkillStats[string] => ({
  listen: [0, 0],
  read: [0, 0],
  write: [0, 0],
  speak: [0, 0],
  lastAt: Date.parse('2026-01-01T00:00:00Z'),
  ...over,
})

describe('word skill ledger', () => {
  it('appendAnswerEvent 累计分项正确率（按统一词形）', () => {
    const s = fakeStorage()
    appendAnswerEvent(ev('a1::der Hund', 'dictation', true), s)
    appendAnswerEvent(ev('a1::der Hund', 'cloze', false), s)
    appendAnswerEvent(ev('course::Hund', 'listen', true), s)
    const all = loadWordSkillStats(s)
    expect(all.hund.listen).toEqual([2, 2])
    expect(all.hund.write).toEqual([0, 1])
  })
})

describe('掌握分', () => {
  it('多技能都高 + 稳定性大 + 刚练过 → 达标', () => {
    const s: WordSkillStats = { hund: stats({ listen: [5, 5], read: [5, 5], write: [4, 4] }) }
    const review = { learnedDay: { 'a1::der Hund': '2026-01-01' }, stabS: { 'a1::der Hund': 90 } }
    const m = masteryForHead('hund', s, stabilityByHead(review), '2026-01-02')!
    expect(m.graduated).toBe(true)
    expect(m.accuracy).toBeGreaterThanOrEqual(0.88)
  })

  it('一项技能明显偏弱时不达标（总分高也要拦）', () => {
    const s: WordSkillStats = { hund: stats({ listen: [20, 20], write: [2, 3] }) }
    const review = { learnedDay: { 'a1::der Hund': '2026-01-01' }, stabS: { 'a1::der Hund': 90 } }
    const m = masteryForHead('hund', s, stabilityByHead(review), '2026-01-02')!
    expect(m.accuracy).toBeGreaterThanOrEqual(0.88)
    expect(m.graduated).toBe(false)
  })

  it('正确率不变但隔太久、稳定性小 → 保持率掉下来，不达标（会复活）', () => {
    const s: WordSkillStats = { hund: stats({ listen: [5, 5], read: [5, 5], write: [4, 4] }) }
    const review = { learnedDay: { 'a1::der Hund': '2026-01-01' }, stabS: { 'a1::der Hund': 10 } }
    const recent = masteryForHead('hund', s, stabilityByHead(review), '2026-01-02')!
    const stale = masteryForHead('hund', s, stabilityByHead(review), '2026-12-31')!
    expect(recent.retention).toBeGreaterThan(stale.retention)
    expect(stale.graduated).toBe(false)
  })

  it('样本太少不达标', () => {
    const s: WordSkillStats = { hund: stats({ listen: [2, 2], write: [2, 2] }) }
    const review = { learnedDay: { 'a1::der Hund': '2026-01-01' }, stabS: { 'a1::der Hund': 90 } }
    expect(masteryForHead('hund', s, stabilityByHead(review), '2026-01-02')!.graduated).toBe(false)
    expect(smoothedAccuracy(0, 0)).toBe(0.75)
  })

  it('graduatedHeads 只收达标词的统一词形', () => {
    const s: WordSkillStats = {
      hund: stats({ listen: [5, 5], write: [4, 4] }),
      katze: stats({ listen: [1, 3] }),
    }
    const review = {
      learnedDay: { 'a1::der Hund': '2026-01-01', 'a1::die Katze': '2026-01-01' },
      stabS: { 'a1::der Hund': 90, 'a1::die Katze': 90 },
    }
    const heads = graduatedHeads(s, review, '2026-01-02')
    expect(heads.has('hund')).toBe(true)
    expect(heads.has('katze')).toBe(false)
  })
})

describe('课程到期复习达标停排', () => {
  it('盒子≥3 且平滑正确率≥85%（样本≥4）不再到期', () => {
    const base = { ...emptyProgress(1000), unlockAll: true, completedUnitIds: ['a1-08-verbs'] }
    const past = 0
    const state = {
      ...base,
      items: {
        'verb-sein': { box: 4 as const, dueAt: past, correctCount: 9, wrongCount: 1, lastResult: 'correct' as const },
        'verb-haben': { box: 4 as const, dueAt: past, correctCount: 2, wrongCount: 2, lastResult: 'correct' as const },
        'verb-wohnen': { box: 1 as const, dueAt: past, correctCount: 9, wrongCount: 0, lastResult: 'correct' as const },
      },
    }
    const due = dueItems(state, 1000)
    expect(due).not.toContain('verb-sein')
    expect(due).toContain('verb-haben')
    expect(due).toContain('verb-wohnen')
  })
})

import { describe, expect, it } from 'vitest'
import {
  appendAnswerEvent,
  baselineFor,
  classifyAnswer,
  loadAnswerEvents,
  retentionStats,
  shadowStats,
  type AnswerEvent,
} from './bank-answer-events'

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

function ev(partial: Partial<AnswerEvent>): AnswerEvent {
  return {
    key: 'a1::Haus',
    kind: 'dictation',
    correct: true,
    quality: 'fluent',
    latencyMs: 2000,
    firstKeyMs: 800,
    replays: 0,
    deletions: 0,
    at: 0,
    ...partial,
  }
}

describe('classifyAnswer', () => {
  const base = { baselineMs: 2000, firstKeyBaselineMs: 800 }

  it('答对且用时在基线内为 fluent；答错（含快答错）为 fail', () => {
    expect(
      classifyAnswer({ correct: true, latencyMs: 1800, firstKeyMs: 700, replays: 0, deletions: 0, ...base }),
    ).toBe('fluent')
    expect(
      classifyAnswer({ correct: false, latencyMs: 900, firstKeyMs: 300, replays: 0, deletions: 0, ...base }),
    ).toBe('fail')
  })

  it('答对但慢/首键迟/重播多/删改多判 effortful', () => {
    expect(
      classifyAnswer({ correct: true, latencyMs: 4000, firstKeyMs: 800, replays: 0, deletions: 0, ...base }),
    ).toBe('effortful') // ratio 2.0
    expect(
      classifyAnswer({ correct: true, latencyMs: 2000, firstKeyMs: 2600, replays: 0, deletions: 0, ...base }),
    ).toBe('effortful') // first-key ratio 3.25
    expect(
      classifyAnswer({ correct: true, latencyMs: 2000, firstKeyMs: 800, replays: 2, deletions: 0, ...base }),
    ).toBe('effortful')
    expect(
      classifyAnswer({ correct: true, latencyMs: 2000, firstKeyMs: 800, replays: 0, deletions: 3, ...base }),
    ).toBe('effortful')
  })
})

describe('baselineFor 与事件存储', () => {
  it('同词长桶答对样本中位数优先；样本不足回退先验', () => {
    const events: AnswerEvent[] = []
    for (let i = 0; i < 25; i++) {
      events.push(ev({ key: 'a1::Haus', latencyMs: 1000 + i * 100, firstKeyMs: 400 }))
    }
    // Haus (4 letters, short bucket): median of 1000..3400 step100 (25 values) = 2200
    expect(baselineFor('Haus', events).latencyMs).toBe(2200)
    // 无样本：800 + 350*len
    expect(baselineFor('Haus', []).latencyMs).toBe(800 + 350 * 4)
    expect(baselineFor('die Schule', []).latencyMs).toBe(800 + 350 * 6)
  })

  it('retentionStats 只计间隔 ≥20 小时的再答，并算吃力占比', () => {
    const h = 3600 * 1000
    const events = [
      ev({ key: 'a1::Haus', at: 0, correct: true }),
      ev({ key: 'a1::Haus', at: 2 * h, correct: true }), // 同日，不计再答
      ev({ key: 'a1::Haus', at: 30 * h, correct: true, quality: 'effortful' }), // 再答对（吃力）
      ev({ key: 'a1::Haus', at: 60 * h, correct: false, quality: 'fail' }), // 再答错
      ev({ key: 'a1::Baum', at: 0, correct: true }), // 首答不计
    ]
    const s = retentionStats(events)
    expect(s.returning).toBe(2)
    expect(s.returningCorrect).toBe(1)
    expect(s.effortfulShare).toBeCloseTo(0.25) // 4 次答对里 1 次吃力
  })

  it('shadowStats 只计带 predR 的样本并算 Brier', () => {
    const events = [
      ev({ at: 0, correct: true, predR: 0.9 }),
      ev({ at: 1, correct: false, predR: 0.5 }),
      ev({ at: 2, correct: true }), // 无预测不计
    ]
    const s = shadowStats(events)
    expect(s.samples).toBe(2)
    expect(s.brier).toBeCloseTo(((0.9 - 1) ** 2 + (0.5 - 0) ** 2) / 2)
    expect(s.actualRate).toBe(0.5)
  })

  it('appendAnswerEvent 持久化并截断到最近 500 条', () => {
    const storage = new MemoryStorage()
    appendAnswerEvent(ev({ at: 1 }), storage)
    expect(loadAnswerEvents(storage)).toHaveLength(1)
    let last: AnswerEvent[] = []
    for (let i = 0; i < 600; i++) last = appendAnswerEvent(ev({ at: i }), storage)
    expect(last).toHaveLength(500)
    expect(loadAnswerEvents(storage)[0].at).toBe(100)
  })
})

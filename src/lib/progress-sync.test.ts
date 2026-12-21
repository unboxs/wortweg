import { describe, expect, it } from 'vitest'
import {
  SYNC_CODE_STORAGE_KEY,
  collectProgressSnapshot,
  describeSnapshot,
  restoreProgressSnapshot,
} from './progress-sync'

class MemoryStorage {
  private map = new Map<string, string>()
  get length(): number {
    return this.map.size
  }
  key(i: number): string | null {
    return [...this.map.keys()][i] ?? null
  }
  getItem(k: string): string | null {
    return this.map.get(k) ?? null
  }
  setItem(k: string, v: string): void {
    this.map.set(k, v)
  }
  removeItem(k: string): void {
    this.map.delete(k)
  }
}

describe('progress-sync 进度快照', () => {
  it('只收集 wortweg 前缀，排除同步码与代理状态', () => {
    const s = new MemoryStorage()
    s.setItem('wortweg-storage', '{"state":1}')
    s.setItem('wortweg-bank-learned-v1', '["a1::Haus"]')
    s.setItem('wortweg.verbQuest.v1', '{"xp":3}')
    s.setItem(SYNC_CODE_STORAGE_KEY, 'SECRET-CODE')
    s.setItem('wortweg-proxy-status', '{"state":"ok"}')
    s.setItem('other-app', 'nope')
    const snap = collectProgressSnapshot(s)
    expect(Object.keys(snap.entries).sort()).toEqual(
      ['wortweg-bank-learned-v1', 'wortweg-storage', 'wortweg.verbQuest.v1'].sort(),
    )
    expect(snap.v).toBe(1)
    expect(snap.exportedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/)
  })

  it('恢复是镜像语义：写入快照键并删除远端没有的旧进度键，不动同步码', () => {
    const s = new MemoryStorage()
    s.setItem('wortweg-storage', 'old')
    s.setItem('wortweg-course-progress', 'stale')
    s.setItem(SYNC_CODE_STORAGE_KEY, 'SECRET-CODE')
    const n = restoreProgressSnapshot(
      { v: 1, exportedAt: '2026-12-21T00:00:00.000Z', entries: { 'wortweg-storage': 'new', 'wortweg-bank-learned-v1': '[]' } },
      s,
    )
    expect(n).toBe(2)
    expect(s.getItem('wortweg-storage')).toBe('new')
    expect(s.getItem('wortweg-bank-learned-v1')).toBe('[]')
    expect(s.getItem('wortweg-course-progress')).toBeNull()
    expect(s.getItem(SYNC_CODE_STORAGE_KEY)).toBe('SECRET-CODE')
  })

  it('描述摘要含导出时间与项数', () => {
    const text = describeSnapshot({ v: 1, exportedAt: '2026-12-21T08:00:00.000Z', entries: { a: '1', b: '2' } })
    expect(text).toContain('2 项数据')
  })
})

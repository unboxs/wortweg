import { describe, expect, it } from 'vitest'
import {
  collectProgressSnapshot,
  snapshotHash,
  SYNC_AUTO_STORAGE_KEY,
  SYNC_CODE_STORAGE_KEY,
  SYNC_HASH_STORAGE_KEY,
  type ProgressSnapshot,
} from './progress-sync'
import { hasUnsyncedChanges, pullIfClean } from './auto-sync'
import { encryptSnapshot } from './sync-crypto'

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

const CODE = 'ABCDE-FGHJK-MNPQR-STUVW'

async function remoteResponse(snapshot: ProgressSnapshot): Promise<Response> {
  const payload = await encryptSnapshot(CODE, snapshot)
  return new Response(JSON.stringify(payload), { status: 200 })
}

describe('snapshotHash / hasUnsyncedChanges', () => {
  it('哈希与键顺序无关，内容变化则不同', async () => {
    const a: ProgressSnapshot = { v: 1, exportedAt: 'x', entries: { 'wortweg-a': '1', 'wortweg-b': '2' } }
    const b: ProgressSnapshot = { v: 1, exportedAt: 'y', entries: { 'wortweg-b': '2', 'wortweg-a': '1' } }
    expect(await snapshotHash(a)).toBe(await snapshotHash(b))
    const c: ProgressSnapshot = { v: 1, exportedAt: 'x', entries: { 'wortweg-a': '1', 'wortweg-b': '3' } }
    expect(await snapshotHash(a)).not.toBe(await snapshotHash(c))
    const withOpenDays: ProgressSnapshot = {
      v: 1,
      exportedAt: 'x',
      entries: { ...a.entries, 'wortweg-open-days-v1': '["2026-12-22"]' },
    }
    expect(await snapshotHash(withOpenDays)).toBe(await snapshotHash(a))
  })

  it('簿记键不打包进快照，也不影响未同步判断', async () => {
    const s = new MemoryStorage()
    s.setItem('wortweg-storage', '{"state":1}')
    s.setItem(SYNC_CODE_STORAGE_KEY, CODE)
    s.setItem(SYNC_HASH_STORAGE_KEY, 'h')
    s.setItem(SYNC_AUTO_STORAGE_KEY, 'off')
    const snap = collectProgressSnapshot(s)
    expect(Object.keys(snap.entries)).toEqual(['wortweg-storage'])

    s.setItem(SYNC_HASH_STORAGE_KEY, await snapshotHash(snap))
    expect(await hasUnsyncedChanges(s)).toBe(false)
    s.setItem('wortweg-storage', '{"state":2}')
    expect(await hasUnsyncedChanges(s)).toBe(true)
    s.removeItem(SYNC_HASH_STORAGE_KEY)
    expect(await hasUnsyncedChanges(s)).toBe(false) // 从未同步过：不擅自覆盖云端
  })
})

describe('pullIfClean 打开应用时自动拉取', () => {
  async function cleanStorageWith(entries: Record<string, string>): Promise<MemoryStorage> {
    const s = new MemoryStorage()
    for (const [k, v] of Object.entries(entries)) s.setItem(k, v)
    s.setItem(SYNC_CODE_STORAGE_KEY, CODE)
    s.setItem(SYNC_HASH_STORAGE_KEY, await snapshotHash(collectProgressSnapshot(s)))
    return s
  }

  it('本机干净且云端更新 → 覆盖本机并更新哈希', async () => {
    const s = await cleanStorageWith({ 'wortweg-storage': '{"old":1}' })
    const remote: ProgressSnapshot = {
      v: 1,
      exportedAt: '2026-12-22T00:00:00.000Z',
      entries: { 'wortweg-storage': '{"new":2}', 'wortweg-course-progress': '{"box":3}' },
    }
    const pulled = await pullIfClean(s, () => remoteResponse(remote), true)
    expect(pulled).toBe(true)
    expect(s.getItem('wortweg-storage')).toBe('{"new":2}')
    expect(s.getItem('wortweg-course-progress')).toBe('{"box":3}')
    expect(s.getItem(SYNC_HASH_STORAGE_KEY)).toBe(await snapshotHash(remote))
  })

  it('本机有未上传改动 → 不拉取、不覆盖（fetch 不会被调用）', async () => {
    const s = await cleanStorageWith({ 'wortweg-storage': '{"old":1}' })
    s.setItem('wortweg-storage', '{"local-new":9}')
    let called = false
    const pulled = await pullIfClean(
      s,
      () => {
        called = true
        return remoteResponse({ v: 1, exportedAt: 'x', entries: {} })
      },
      true,
    )
    expect(pulled).toBe(false)
    expect(called).toBe(false)
    expect(s.getItem('wortweg-storage')).toBe('{"local-new":9}')
  })

  it('自动同步关闭或没有同步码 → 不拉取', async () => {
    const s = await cleanStorageWith({ 'wortweg-storage': '{"old":1}' })
    expect(await pullIfClean(s, () => remoteResponse({ v: 1, exportedAt: 'x', entries: {} }), false)).toBe(false)
    s.removeItem(SYNC_CODE_STORAGE_KEY)
    expect(await pullIfClean(s, () => remoteResponse({ v: 1, exportedAt: 'x', entries: {} }), true)).toBe(false)
  })

  it('云端与本机一致 → 不重复覆盖', async () => {
    const s = await cleanStorageWith({ 'wortweg-storage': '{"same":1}' })
    const same = collectProgressSnapshot(s)
    expect(await pullIfClean(s, () => remoteResponse(same), true)).toBe(false)
  })
})

/**
 * 进度快照：把全部 wortweg 前缀的 localStorage 键打成一个 JSON，用于跨设备同步/备份。
 * Anki 媒体在 IndexedDB，体积大且每台设备重新导入即可，不打包。
 * 同步码本身与瞬态的代理状态不打包（否则换设备会覆盖自己的码）。
 */

export const SYNC_CODE_STORAGE_KEY = 'wortweg-sync-code'
export const SYNC_LAST_STORAGE_KEY = 'wortweg-sync-last'
export const SYNC_HASH_STORAGE_KEY = 'wortweg-sync-last-hash'
export const SYNC_AUTO_STORAGE_KEY = 'wortweg-sync-auto'

const EXCLUDED = new Set([
  SYNC_CODE_STORAGE_KEY,
  SYNC_LAST_STORAGE_KEY,
  SYNC_HASH_STORAGE_KEY,
  SYNC_AUTO_STORAGE_KEY,
  'wortweg-proxy-status',
])

/** 同步自身的簿记键：不打包进快照，也不触发自动上传（否则会自激循环）。 */
export function isSyncBookkeepingKey(key: string): boolean {
  return EXCLUDED.has(key)
}

/**
 * 易变键：会随打开应用自动写入（打开记录），既不作为「有未上传改动」的依据，
 * 也不触发自动上传，避免刚打开就覆盖云端更新的进度。仍会随快照一起同步。
 */
const VOLATILE_KEYS = new Set(['wortweg-open-days-v1'])

export function isSyncVolatileKey(key: string): boolean {
  return isSyncBookkeepingKey(key) || VOLATILE_KEYS.has(key)
}

/** 快照内容哈希（键排序后 SHA-256，忽略易变键）：判断本机自上次同步后是否有新改动。 */
export async function snapshotHash(snapshot: ProgressSnapshot): Promise<string> {
  const sorted = Object.fromEntries(
    Object.entries(snapshot.entries)
      .filter(([k]) => !VOLATILE_KEYS.has(k))
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  )
  const bytes = new TextEncoder().encode(JSON.stringify(sorted))
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** 自动同步是否开启（默认开；设置页可关）。 */
export function autoSyncEnabled(storage: Pick<Storage, 'getItem'> = localStorage): boolean {
  return storage.getItem(SYNC_AUTO_STORAGE_KEY) !== 'off'
}

export interface ProgressSnapshot {
  v: 1
  exportedAt: string
  entries: Record<string, string>
}

type FullStorage = Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem' | 'removeItem'>

export function collectProgressSnapshot(storage: FullStorage = localStorage): ProgressSnapshot {
  const entries: Record<string, string> = {}
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i)
    if (!key || !key.startsWith('wortweg') || EXCLUDED.has(key)) continue
    const value = storage.getItem(key)
    if (value != null) entries[key] = value
  }
  return { v: 1, exportedAt: new Date().toISOString(), entries }
}

/**
 * 用快照整体覆盖本机进度（镜像语义：远端没有的 wortweg 键会被删掉），
 * 返回写入的键数。调用方应先确认，再刷新页面让各模块重新加载。
 */
export function restoreProgressSnapshot(
  snapshot: ProgressSnapshot,
  storage: FullStorage = localStorage,
): number {
  const entries = snapshot?.entries ?? {}
  const stale: string[] = []
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i)
    if (!key || !key.startsWith('wortweg') || EXCLUDED.has(key)) continue
    if (!(key in entries)) stale.push(key)
  }
  for (const key of stale) storage.removeItem(key)
  let written = 0
  for (const [key, value] of Object.entries(entries)) {
    if (!key.startsWith('wortweg') || EXCLUDED.has(key) || typeof value !== 'string') continue
    storage.setItem(key, value)
    written++
  }
  return written
}

/** 一句话摘要：多少项、导出时间，用于恢复前确认。 */
export function describeSnapshot(snapshot: ProgressSnapshot): string {
  const n = Object.keys(snapshot?.entries ?? {}).length
  const at = snapshot?.exportedAt ? new Date(snapshot.exportedAt).toLocaleString('zh-CN') : '未知时间'
  return `${at} 导出的进度（${n} 项数据）`
}

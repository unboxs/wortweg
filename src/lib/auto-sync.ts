/**
 * 自动同步：
 * - 本机 localStorage 一有变化（同标签页经补丁事件、其它标签页经 storage 事件），
 *   4 秒去抖后自动上传（需已保存同步码且自动同步未关闭）；
 * - 应用打开时只有「本机自上次同步后没有新改动」才自动拉取云端，避免覆盖未上传进度；
 *   拉取成功后调用方刷新页面。
 * 同步自身的簿记键（码、时间、哈希）不触发上传，否则会自激循环。
 */
import {
  autoSyncEnabled,
  collectProgressSnapshot,
  isSyncVolatileKey,
  restoreProgressSnapshot,
  snapshotHash,
  SYNC_CODE_STORAGE_KEY,
  SYNC_HASH_STORAGE_KEY,
} from './progress-sync'
import { downloadProgress } from './sync-client'

export const STORAGE_CHANGED_EVENT = 'wortweg-storage-changed'
export const AUTO_SYNC_DEBOUNCE_MS = 4000

type FullStorage = Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem' | 'removeItem'>
type FetchLike = (input: string, init?: RequestInit) => Promise<Response>

let patched = false

/** 监听本机存储变化。返回取消函数。 */
export function installStorageWatcher(onChange: () => void, win: Window = window): () => void {
  if (!patched) {
    const ls = win.localStorage
    const origSet = ls.setItem.bind(ls)
    const origRemove = ls.removeItem.bind(ls)
    const origClear = ls.clear.bind(ls)
    ls.setItem = (k, v) => {
      origSet(k, v)
      if (!isSyncVolatileKey(k)) win.dispatchEvent(new Event(STORAGE_CHANGED_EVENT))
    }
    ls.removeItem = (k) => {
      origRemove(k)
      if (!isSyncVolatileKey(k)) win.dispatchEvent(new Event(STORAGE_CHANGED_EVENT))
    }
    ls.clear = () => {
      origClear()
      win.dispatchEvent(new Event(STORAGE_CHANGED_EVENT))
    }
    patched = true
  }
  const onStorage = (e: StorageEvent) => {
    if (!e.key || !isSyncVolatileKey(e.key)) onChange()
  }
  const onLocal = () => onChange()
  win.addEventListener(STORAGE_CHANGED_EVENT, onLocal)
  win.addEventListener('storage', onStorage as EventListener)
  return () => {
    win.removeEventListener(STORAGE_CHANGED_EVENT, onLocal)
    win.removeEventListener('storage', onStorage as EventListener)
  }
}

/** 本机自上次上传/恢复后是否有新改动（从未同步过时返回 false，不擅自覆盖云端）。 */
export async function hasUnsyncedChanges(storage: FullStorage = localStorage): Promise<boolean> {
  const lastHash = storage.getItem(SYNC_HASH_STORAGE_KEY)
  if (!lastHash) return false
  return (await snapshotHash(collectProgressSnapshot(storage))) !== lastHash
}

/**
 * 打开应用时拉取：仅当已保存同步码、自动同步开启、且本机没有未上传改动时。
 * 返回 true 表示已用云端覆盖本机（调用方应刷新页面）。
 */
export async function pullIfClean(
  storage: FullStorage = localStorage,
  fetchImpl: FetchLike = fetch,
  autoEnabled: boolean = autoSyncEnabled(storage),
): Promise<boolean> {
  const code = storage.getItem(SYNC_CODE_STORAGE_KEY)
  if (!code || !autoEnabled) return false
  const lastHash = storage.getItem(SYNC_HASH_STORAGE_KEY)
  if (!lastHash) return false
  const localHash = await snapshotHash(collectProgressSnapshot(storage))
  if (localHash !== lastHash) return false
  const r = await downloadProgress(code, fetchImpl)
  if (!r.ok || !r.snapshot) return false
  const remoteHash = await snapshotHash(r.snapshot)
  if (remoteHash === localHash) return false
  restoreProgressSnapshot(r.snapshot, storage)
  storage.setItem(SYNC_HASH_STORAGE_KEY, remoteHash)
  return true
}

/**
 * 同步客户端：调用 /api/sync 上传/下载加密进度快照。
 * 下载只解密到内存，是否覆盖本机由界面确认（restoreProgressSnapshot）。
 */
import { decryptSnapshot, encryptSnapshot, syncCodeId, type EncryptedPayload } from './sync-crypto'
import {
  collectProgressSnapshot,
  snapshotHash,
  SYNC_HASH_STORAGE_KEY,
  type ProgressSnapshot,
} from './progress-sync'

export const SYNC_API = '/api/sync'

export interface SyncResult {
  ok: boolean
  error?: string
  snapshot?: ProgressSnapshot
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>

function errorForStatus(status: number, action: string): string {
  if (status === 503) return '同步服务未配置：Cloudflare 上还没有绑定 KV（绑定名 SYNC）。'
  if (status === 400) return '同步码格式不对，请检查是否输错。'
  return `${action}失败（${status}）。`
}

export async function uploadProgress(code: string, fetchImpl: FetchLike = fetch): Promise<SyncResult> {
  const id = await syncCodeId(code)
  const snapshot = collectProgressSnapshot()
  const payload = await encryptSnapshot(code, snapshot)
  const res = await fetchImpl(`${SYNC_API}?id=${id}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) return { ok: false, error: errorForStatus(res.status, '上传') }
  const last = new Date().toISOString()
  localStorage.setItem('wortweg-sync-last', last)
  // 记下已同步内容的哈希：自动拉取据此判断本机有没有未上传改动
  localStorage.setItem(SYNC_HASH_STORAGE_KEY, await snapshotHash(snapshot))
  return { ok: true }
}

export async function downloadProgress(code: string, fetchImpl: FetchLike = fetch): Promise<SyncResult> {
  const id = await syncCodeId(code)
  const res = await fetchImpl(`${SYNC_API}?id=${id}`)
  if (res.status === 404) return { ok: false, error: '这个同步码还没有上传过进度。' }
  if (!res.ok) return { ok: false, error: errorForStatus(res.status, '下载') }
  const payload = (await res.json()) as EncryptedPayload
  try {
    const snapshot = (await decryptSnapshot(code, payload)) as ProgressSnapshot
    if (!snapshot || typeof snapshot !== 'object' || typeof snapshot.entries !== 'object') {
      return { ok: false, error: '云端数据不是有效的进度快照。' }
    }
    return { ok: true, snapshot }
  } catch {
    return { ok: false, error: '同步码不对或数据已损坏，解密失败。' }
  }
}

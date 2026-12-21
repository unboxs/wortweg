/**
 * 跨设备同步契约：同步码在客户端哈希成 64 位十六进制 id，服务端只按 id 存取
 * 端到端加密后的进度快照，永远看不到同步码原文，也解不开内容。
 */

export const SYNC_ID_RE = /^[a-f0-9]{64}$/
export const SYNC_MAX_BYTES = 2_000_000
export const SYNC_STORAGE_PREFIX = 'wortweg-sync-v1:'

export function syncStorageKey(id: string): string {
  return `${SYNC_STORAGE_PREFIX}${id}`
}

/** 只依赖 get/put，Cloudflare KV 与开发内存实现都满足。 */
export interface SyncKV {
  get(key: string): Promise<string | null>
  put(key: string, value: string): Promise<void>
}

export interface SyncEnv {
  /** Cloudflare Pages 的 KV 绑定，变量名 SYNC。未绑定时接口返回 503。 */
  SYNC?: SyncKV
}

/** 服务端只校验密文外壳的形状，不解密。 */
export interface SyncPayloadEnvelope {
  v: number
  iv: string
  ct: string
}

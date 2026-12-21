import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { handleSyncRequest } from '../../functions/sync-handler.ts'
import { SYNC_MAX_BYTES, type SyncKV } from '../../functions/sync-contract.ts'

const ID = 'a'.repeat(64)

function memKv(): SyncKV & { raw: Map<string, string> } {
  const raw = new Map<string, string>()
  return {
    raw,
    get: async (k) => raw.get(k) ?? null,
    put: async (k, v) => {
      raw.set(k, v)
    },
  }
}

const req = (method: string, id = ID, body?: string) =>
  new Request(`https://wortweg.test/api/sync?id=${id}`, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body,
  })

const envelope = JSON.stringify({ v: 1, iv: 'AAAAAAAAAAAAAAAA', ct: 'ciphertext' })

describe('handleSyncRequest /api/sync', () => {
  it('未绑定 KV → 503（提示绑定名 SYNC）', async () => {
    const r = await handleSyncRequest(req('GET'), {})
    expect(r.status).toBe(503)
    expect(((await r.json()) as { error: string }).error).toContain('SYNC')
  })

  it('非法 id → 400；不支持的方法 → 405', async () => {
    const kv = memKv()
    expect((await handleSyncRequest(req('GET', 'short'), { SYNC: kv })).status).toBe(400)
    expect((await handleSyncRequest(req('POST'), { SYNC: kv })).status).toBe(405)
  })

  it('PUT 后 GET 原样取回密文；未上传 → 404', async () => {
    const kv = memKv()
    expect((await handleSyncRequest(req('GET'), { SYNC: kv })).status).toBe(404)
    const put = await handleSyncRequest(req('PUT', ID, envelope), { SYNC: kv })
    expect(put.status).toBe(200)
    const get = await handleSyncRequest(req('GET'), { SYNC: kv })
    expect(get.status).toBe(200)
    expect(await get.text()).toBe(envelope)
    expect(kv.raw.has(`wortweg-sync-v1:${ID}`)).toBe(true)
  })

  it('拒绝坏 JSON、缺字段与超大体积', async () => {
    const kv = memKv()
    expect((await handleSyncRequest(req('PUT', ID, '{oops'), { SYNC: kv })).status).toBe(400)
    expect((await handleSyncRequest(req('PUT', ID, JSON.stringify({ v: 1 })), { SYNC: kv })).status).toBe(400)
    const huge = JSON.stringify({ v: 1, iv: 'x', ct: 'y'.repeat(SYNC_MAX_BYTES) })
    expect((await handleSyncRequest(req('PUT', ID, huge), { SYNC: kv })).status).toBe(413)
  })

  it('设置页有同步入口且本地开发代理已接上', () => {
    const settings = readFileSync(
      fileURLToPath(new URL('../pages/Settings.tsx', import.meta.url)),
      'utf8',
    )
    expect(settings).toContain('跨设备同步')
    expect(settings).toContain('uploadProgress')
    expect(settings).toContain('downloadProgress')
    expect(settings).toContain('restoreProgressSnapshot')
    const vite = readFileSync(fileURLToPath(new URL('../../vite.config.ts', import.meta.url)), 'utf8')
    expect(vite).toContain('syncDevProxy')
    expect(vite).toContain('handleSyncRequest')
  })
})

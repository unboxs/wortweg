/**
 * Cloudflare Pages Function core for cross-device progress sync.
 * GET  /api/sync?id=<hash>   → 加密快照（不存在 404）
 * PUT  /api/sync?id=<hash>   → 覆盖保存加密快照
 * 只把密文原样存进 KV；没有同步码无法解密，也没有账号系统。
 */
import {
  SYNC_ID_RE,
  SYNC_MAX_BYTES,
  syncStorageKey,
  type SyncEnv,
} from './sync-contract.ts'

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  })
}

export async function handleSyncRequest(request: Request, env: SyncEnv): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'PUT') {
    return json(405, { error: '只接受 GET / PUT' })
  }
  const id = new URL(request.url).searchParams.get('id') ?? ''
  if (!SYNC_ID_RE.test(id)) {
    return json(400, { error: '同步码格式不对' })
  }
  const kv = env.SYNC
  if (!kv || typeof kv.get !== 'function' || typeof kv.put !== 'function') {
    return json(503, { error: '同步服务未配置：需要在 Cloudflare Pages 绑定 KV（绑定名 SYNC）' })
  }
  const key = syncStorageKey(id)
  if (request.method === 'GET') {
    const raw = await kv.get(key)
    if (!raw) return json(404, { error: '还没有上传过进度' })
    return new Response(raw, {
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    })
  }
  const body = await request.text()
  if (body.length > SYNC_MAX_BYTES) {
    return json(413, { error: '进度数据太大' })
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(body)
  } catch {
    return json(400, { error: '不是合法 JSON' })
  }
  const env2 = parsed as { v?: unknown; iv?: unknown; ct?: unknown } | null
  if (!env2 || typeof env2.v !== 'number' || typeof env2.iv !== 'string' || typeof env2.ct !== 'string') {
    return json(400, { error: '快照格式不对' })
  }
  await kv.put(key, body)
  return json(200, { ok: true })
}

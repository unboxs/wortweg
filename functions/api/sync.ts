import { handleSyncRequest } from '../sync-handler.ts'
import type { SyncEnv } from '../sync-contract.ts'

interface PagesContext {
  request: Request
  env: SyncEnv
}

/** /api/sync — 加密进度快照的存取，KV 绑定名 SYNC。 */
export function onRequest(context: PagesContext): Promise<Response> {
  return handleSyncRequest(context.request, context.env)
}

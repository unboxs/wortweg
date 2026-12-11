import { ASR_TIMEOUT_MS, isAsrFailureCode, type AsrFailureCode } from '../../functions/asr-contract.ts'
import { cloudFailureText } from './shadow-session'

export type AsrOutcome = { ok: true; text: string } | { ok: false; code: AsrFailureCode; message: string }

function statusToCode(status: number): AsrFailureCode {
  if (status === 503) return 'unavailable'
  if (status === 429) return 'quota'
  if (status === 504) return 'timeout'
  if (status === 413) return 'too_large'
  if (status === 400 || status === 415) return 'bad_audio'
  return 'error'
}

/**
 * POST 一段跟读录音到同源 /api/asr，带客户端超时。
 * 只返回文字或带原因的失败码，不把错误堆栈带给界面。
 */
export async function transcribeRecording(
  blob: Blob,
  opts: { endpoint?: string; timeoutMs?: number; fetchImpl?: typeof fetch } = {},
): Promise<AsrOutcome> {
  const doFetch = opts.fetchImpl ?? fetch
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? ASR_TIMEOUT_MS)
  try {
    const response = await doFetch(opts.endpoint ?? '/api/asr', {
      method: 'POST',
      headers: { 'content-type': blob.type || 'audio/webm' },
      body: blob,
      signal: controller.signal,
    })
    const data = (await response.json().catch(() => null)) as
      | { ok?: boolean; text?: unknown; code?: unknown; message?: unknown }
      | null
    if (response.ok && data?.ok && typeof data.text === 'string') {
      return { ok: true, text: data.text }
    }
    const code = isAsrFailureCode(data?.code) ? data.code : statusToCode(response.status)
    const message = typeof data?.message === 'string' && data.message ? data.message : cloudFailureText(code)
    return { ok: false, code, message }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: false, code: 'timeout', message: cloudFailureText('timeout') }
    }
    return { ok: false, code: 'error', message: cloudFailureText('error') }
  } finally {
    clearTimeout(timer)
  }
}

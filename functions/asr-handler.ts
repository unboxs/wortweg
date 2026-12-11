import {
  ASR_MAX_BYTES,
  ASR_MODEL,
  ASR_TIMEOUT_MS,
  classifyAsrError,
  isAudioContentType,
  type AsrFailureCode,
} from './asr-contract.ts'

export interface AiBinding {
  run(model: string, input: Record<string, unknown>): Promise<unknown>
}

export interface AsrEnv {
  AI?: AiBinding
}

interface AsrFailureBody {
  ok: false
  code: AsrFailureCode
  message: string
}

function fail(status: number, code: AsrFailureCode, message: string): Response {
  const body: AsrFailureBody = { ok: false, code, message }
  return Response.json(body, { status })
}

function toBase64(bytes: Uint8Array): string {
  let out = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    out += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(out)
}

class AsrTimeout extends Error {}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      setTimeout(() => reject(new AsrTimeout()), ms)
    }),
  ])
}

/**
 * POST /api/asr — receives a short recording, transcribes it with Workers AI
 * Whisper (German), and returns { ok: true, text } or a coded failure.
 * Never returns stack traces; never stores the audio.
 */
export async function handleAsrRequest(request: Request, env: AsrEnv): Promise<Response> {
  if (request.method !== 'POST') {
    return fail(405, 'error', '只接受 POST。')
  }
  const ai = env.AI
  if (!ai || typeof ai.run !== 'function') {
    return fail(503, 'unavailable', '云端识别未配置：需要在 Cloudflare Pages 绑定 Workers AI（绑定名 AI）。')
  }
  const contentType = request.headers.get('content-type') ?? ''
  if (!isAudioContentType(contentType)) {
    return fail(415, 'bad_audio', '请上传音频录音。')
  }
  const declaredLength = Number(request.headers.get('content-length') ?? '0')
  if (Number.isFinite(declaredLength) && declaredLength > ASR_MAX_BYTES) {
    return fail(413, 'too_large', '录音太长，云端识别用不了。')
  }
  let bytes: Uint8Array
  try {
    bytes = new Uint8Array(await request.arrayBuffer())
  } catch {
    return fail(400, 'bad_audio', '读取录音失败。')
  }
  if (bytes.byteLength === 0) {
    return fail(400, 'bad_audio', '没有录到声音。')
  }
  if (bytes.byteLength > ASR_MAX_BYTES) {
    return fail(413, 'too_large', '录音太长，云端识别用不了。')
  }
  try {
    const result = (await withTimeout(
      ai.run(ASR_MODEL, { audio: toBase64(bytes), language: 'de', task: 'transcribe' }),
      ASR_TIMEOUT_MS,
    )) as { text?: unknown } | null
    const text = typeof result?.text === 'string' ? result.text.trim() : ''
    if (!text) {
      return fail(502, 'error', '云端识别没有返回文字。')
    }
    return Response.json({ ok: true, text })
  } catch (err) {
    if (err instanceof AsrTimeout) {
      return fail(504, 'timeout', '云端识别超时了。')
    }
    const raw = err instanceof Error ? err.message : String(err)
    const kind = classifyAsrError(raw)
    if (kind === 'quota') {
      return fail(429, 'quota', '云端识别今天的额度用完了。')
    }
    if (kind === 'timeout') {
      return fail(504, 'timeout', '云端识别超时了。')
    }
    return fail(502, 'error', '云端识别暂时不可用。')
  }
}

import { describe, expect, it } from 'vitest'
import { transcribeRecording } from './shadow-cloud'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

const blob = () => new Blob(['fake-audio'], { type: 'audio/webm' })

describe('transcribeRecording', () => {
  it('sends the blob with its real mime type and returns the cloud text', async () => {
    const sent: { current: Request | null } = { current: null }
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      sent.current = new Request(new URL(String(input), 'http://localhost'), init)
      return jsonResponse({ ok: true, text: 'Hallo' })
    }) as unknown as typeof fetch
    const outcome = await transcribeRecording(blob(), { fetchImpl })
    expect(outcome).toEqual({ ok: true, text: 'Hallo' })
    expect(sent.current?.method).toBe('POST')
    expect(sent.current?.headers.get('content-type')).toBe('audio/webm')
  })

  it('maps a quota failure from the server', async () => {
    const fetchImpl = (async () =>
      jsonResponse({ ok: false, code: 'quota', message: '额度用完' }, 429)) as unknown as typeof fetch
    const outcome = await transcribeRecording(blob(), { fetchImpl })
    expect(outcome).toEqual({ ok: false, code: 'quota', message: '额度用完' })
  })

  it('maps an unbound Workers AI to unavailable', async () => {
    const fetchImpl = (async () =>
      jsonResponse({ ok: false, code: 'unavailable' }, 503)) as unknown as typeof fetch
    const outcome = await transcribeRecording(blob(), { fetchImpl })
    expect(outcome.ok).toBe(false)
    if (!outcome.ok) expect(outcome.code).toBe('unavailable')
  })

  it('falls back to status mapping when the body is unusable', async () => {
    const fetchImpl = (async () => new Response('oops', { status: 500 })) as unknown as typeof fetch
    const outcome = await transcribeRecording(blob(), { fetchImpl })
    expect(outcome.ok).toBe(false)
    if (!outcome.ok) expect(outcome.code).toBe('error')
  })

  it('times out when the cloud never answers', async () => {
    const fetchImpl = (async (_input: unknown, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
      })) as unknown as typeof fetch
    const outcome = await transcribeRecording(blob(), { fetchImpl, timeoutMs: 20 })
    expect(outcome.ok).toBe(false)
    if (!outcome.ok) expect(outcome.code).toBe('timeout')
  })

  it('network failures become a plain error without a stack trace', async () => {
    const fetchImpl = (async () => {
      throw new TypeError('offline')
    }) as unknown as typeof fetch
    const outcome = await transcribeRecording(blob(), { fetchImpl })
    expect(outcome.ok).toBe(false)
    if (!outcome.ok) {
      expect(outcome.code).toBe('error')
      expect(outcome.message).not.toContain('TypeError')
    }
  })
})

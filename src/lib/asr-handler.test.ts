import { describe, expect, it } from 'vitest'
import { handleAsrRequest, type AiBinding, type AsrEnv } from '../../functions/asr-handler.ts'

function envWithAi(run: AiBinding['run']): AsrEnv {
  return { AI: { run } }
}

function asrRequest(): Request {
  const bytes = new Uint8Array([1, 2, 3, 4])
  const blob = new Blob([bytes], { type: 'audio/webm' })
  return new Request('https://wortweg.test/api/asr', {
    method: 'POST',
    headers: { 'content-type': 'audio/webm' },
    body: blob,
  })
}

describe('handleAsrRequest error mapping', () => {
  it('maps Workers AI 4006 daily allocation errors to quota (429)', async () => {
    const env = envWithAi(async () => {
      throw new Error('4006: you have used up your daily free allocation of 10,000 neurons')
    })
    const response = await handleAsrRequest(asrRequest(), env)
    expect(response.status).toBe(429)
    const body = (await response.json()) as { ok: boolean; code: string; message: string }
    expect(body.ok).toBe(false)
    expect(body.code).toBe('quota')
  })

  it('maps quota / rate limit style errors to quota (429)', async () => {
    const env = envWithAi(async () => {
      throw new Error('rate limit exceeded for model')
    })
    const response = await handleAsrRequest(asrRequest(), env)
    expect(response.status).toBe(429)
    const body = (await response.json()) as { code: string }
    expect(body.code).toBe('quota')
  })

  it('maps timeout-like errors to timeout (504)', async () => {
    const env = envWithAi(async () => {
      throw new Error('fetch failed: deadline exceeded')
    })
    const response = await handleAsrRequest(asrRequest(), env)
    expect(response.status).toBe(504)
    const body = (await response.json()) as { code: string }
    expect(body.code).toBe('timeout')
  })

  it('keeps other errors as generic 502 without stack traces', async () => {
    const env = envWithAi(async () => {
      throw new Error('some unexpected internal detail')
    })
    const response = await handleAsrRequest(asrRequest(), env)
    expect(response.status).toBe(502)
    const body = (await response.json()) as { code: string; message: string }
    expect(body.code).toBe('error')
    expect(body.message).not.toContain('unexpected internal')
  })

  it('returns unavailable (503) when Workers AI is not bound', async () => {
    const response = await handleAsrRequest(asrRequest(), {})
    expect(response.status).toBe(503)
    const body = (await response.json()) as { code: string }
    expect(body.code).toBe('unavailable')
  })
})

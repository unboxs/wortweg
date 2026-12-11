import { handleAsrRequest, type AsrEnv } from '../asr-handler.ts'

interface PagesContext {
  request: Request
  env: AsrEnv
}

/** POST /api/asr — same-origin cloud transcription via Workers AI Whisper. Secrets stay on context.env. */
export function onRequestPost(context: PagesContext): Promise<Response> {
  return handleAsrRequest(context.request, context.env)
}

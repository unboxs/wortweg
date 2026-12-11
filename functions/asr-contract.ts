/** Shared by the Pages Function and the browser. No secrets and no network calls. */

/** Preferred Whisper model on Workers AI; language is forced to German. */
export const ASR_MODEL = '@cf/openai/whisper-large-v3-turbo'

/** Short shadow-read clips only; anything larger is rejected before hitting the model. */
export const ASR_MAX_BYTES = 2 * 1024 * 1024

/** Server-side guard so a stuck Workers AI call cannot hang the function. */
export const ASR_TIMEOUT_MS = 25000

export const ASR_FAILURE_CODES = ['unavailable', 'quota', 'timeout', 'bad_audio', 'too_large', 'error'] as const
export type AsrFailureCode = (typeof ASR_FAILURE_CODES)[number]

export function isAsrFailureCode(value: unknown): value is AsrFailureCode {
  return typeof value === 'string' && (ASR_FAILURE_CODES as readonly string[]).includes(value)
}

/** Maps a raw Workers AI / fetch error message to a user-facing failure kind. */
export type AsrErrorKind = 'quota' | 'timeout' | 'error'

export function classifyAsrError(raw: string): AsrErrorKind {
  const text = raw.toLowerCase()
  if (/timeout|timed\s*out|deadline/.test(text)) return 'timeout'
  if (/quota|exceeded|daily limit|free allocation|rate\s?limit|neuron|4006/.test(text)) return 'quota'
  return 'error'
}

/** MediaRecorder may produce audio/webm, audio/mp4, audio/aac, audio/ogg… accept any audio/*. */
export function isAudioContentType(type: string): boolean {
  return /^audio\//i.test(type.trim())
}

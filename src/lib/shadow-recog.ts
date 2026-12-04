import type { RecogLike } from './shadow-capture'
import { classifyRecogError, phaseAfterTranscript, type ShadowPhase } from './shadow-session'

export interface RecogEventResults {
  results?: ArrayLike<(ArrayLike<{ transcript?: string }> & { isFinal?: boolean }) | undefined>
}

export interface ShadowRecogLike extends RecogLike {
  start?: () => void
}

/** 取最后一段转写，避免只盯着 results[0] 丢掉后一次结果。 */
export function recognitionTranscript(ev: RecogEventResults | null | undefined): string {
  const results = ev?.results
  if (!results || results.length === 0) return ''
  const last = results[results.length - 1]
  const raw = last?.[0]?.transcript ?? ''
  return String(raw).trim()
}

/** interim 未定时不算结束；没有 isFinal 字段时，这次 onresult 就当最终结果。 */
export function recognitionIsFinal(ev: RecogEventResults | null | undefined): boolean {
  const results = ev?.results
  if (!results || results.length === 0) return false
  const last = results[results.length - 1] as { isFinal?: boolean } | undefined
  if (last && typeof last.isFinal === 'boolean') return last.isFinal
  return true
}

/**
 * 给一次新的跟读绑定回调。必须换新的识别器，并重新挂上 onresult/onerror/onend。
 * 最终结果在 onresult(isFinal) 里就可以结算，不只能等 onend（第二次经常没有 onend）。
 */
export function bindShadowRecognition(input: {
  recog: ShadowRecogLike
  isCurrent: () => boolean
  target: string
  onSettle: (phase: ShadowPhase, heard: string) => void
  onDenied?: () => void
}): { start: () => 'started' | 'failed'; finished: () => boolean } {
  let settled = false
  let transcript = ''
  const settle = (phase: ShadowPhase, heard = '') => {
    if (settled || !input.isCurrent()) return
    settled = true
    input.onSettle(phase, heard)
  }
  input.recog.onresult = (ev: RecogEventResults) => {
    if (!input.isCurrent() || settled) return
    const text = recognitionTranscript(ev)
    if (text) transcript = text
    if (!recognitionIsFinal(ev)) return
    const next = phaseAfterTranscript(input.target, transcript)
    settle(next, next === 'empty' ? '' : transcript)
  }
  input.recog.onerror = (ev: { error: string }) => {
    if (!input.isCurrent() || settled) return
    const kind = classifyRecogError(ev.error)
    if (kind === 'aborted') return
    if (kind === 'denied') {
      input.onDenied?.()
      settle('denied')
      return
    }
    if (kind === 'empty') settle('empty')
    else settle('unclear')
  }
  input.recog.onend = () => {
    if (!input.isCurrent() || settled) return
    const next = phaseAfterTranscript(input.target, transcript)
    settle(next, next === 'empty' ? '' : transcript)
  }
  return {
    finished: () => settled,
    start: () => {
      if (!input.isCurrent() || settled) return 'failed'
      try {
        input.recog.start?.()
        return 'started'
      } catch {
        settle('unclear')
        return 'failed'
      }
    },
  }
}

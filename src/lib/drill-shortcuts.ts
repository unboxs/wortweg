/**
 * COM-30 (t164) — 输入即时匹配 + 电脑端快捷键（纯函数，便于单测）
 *
 * 快捷键（锁定）：
 * - 输入正确即下一词（onChange 实时用 transcribed 比对）
 * - Enter：匹配 → 下一词；非空不匹配 → 显示正确答案；答错反馈中 → 继续；空 → 忽略
 * - Alt+R：重播音频（绝不用 Space，因为德语短语含空格）
 * - Alt+U：不认识（仅学习 / 错词复习卡片）
 * - 1–4：选择题按顺序选（焦点不在输入框时）
 */
import { transcribed } from './exercises'

/** Full live match. Partial prefixes return false and must NOT be treated as wrong. */
export function typedAnswerMatches(typed: string, answer: string): boolean {
  return transcribed(typed, answer)
}

export type TypedEnterVerdict = 'advance' | 'wrong' | 'continue' | 'ignore'

export function judgeTypedEnter(opts: {
  typed: string
  answer: string
  wrongShowing: boolean
  isComposing: boolean
}): TypedEnterVerdict {
  if (opts.isComposing) return 'ignore'
  if (opts.wrongShowing) return 'continue'
  if (typedAnswerMatches(opts.typed, opts.answer)) return 'advance'
  if (opts.typed.trim() === '') return 'ignore'
  return 'wrong'
}

export type DrillKeyEvent = {
  key: string
  code?: string
  altKey: boolean
  ctrlKey?: boolean
  metaKey?: boolean
}

export type DrillKeyAction = 'replay' | 'unknown' | 'enter' | 'mc-1' | 'mc-2' | 'mc-3' | 'mc-4' | 'none'

export function classifyDrillKey(
  e: DrillKeyEvent,
  ctx: { inTextInput: boolean; allowUnknown: boolean; allowMcDigits: boolean },
): DrillKeyAction {
  // AltGr on Windows reports ctrl+alt and types characters — never treat as shortcut.
  if (e.ctrlKey && e.altKey) return 'none'
  if (e.metaKey) return 'none'
  if (e.altKey && !e.ctrlKey) {
    if (e.code === 'KeyR' || e.key === 'r' || e.key === 'R') return 'replay'
    if (ctx.allowUnknown && (e.code === 'KeyU' || e.key === 'u' || e.key === 'U')) return 'unknown'
    return 'none'
  }
  if (e.key === 'Enter') return 'enter'
  if (!ctx.inTextInput && ctx.allowMcDigits && /^[1-4]$/.test(e.key)) {
    return `mc-${e.key}` as DrillKeyAction
  }
  return 'none'
}

export function isTextInputTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  if (!el || !el.tagName) return false
  const tag = el.tagName.toUpperCase()
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(el.isContentEditable)
}

/** Desktop (fine pointer, ≥768px) only — avoid forcing mobile keyboard over the prompt. */
export function shouldAutofocusDrillInput(
  matchMedia: ((q: string) => { matches: boolean }) | undefined = typeof window !== 'undefined'
    ? window.matchMedia?.bind(window)
    : undefined,
): boolean {
  if (!matchMedia) return false
  try {
    return matchMedia('(pointer: fine) and (min-width: 768px)').matches
  } catch {
    return false
  }
}

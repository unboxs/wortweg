import { normalizeDe } from './goldlist'

const SKIP = new Set(['der', 'die', 'das', 'ein', 'eine', 'und'])

function norm(s: string): string {
  return normalizeDe(s)
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** 跟读识别结果是否和词条大体一致。宽松比对，不拿来当考试。 */
export function shadowMatch(target: string, heard: string): boolean {
  const t = norm(target)
  const h = norm(heard)
  if (!t || !h) return false
  if (h.includes(t) || t.includes(h)) return true
  const words = t.split(' ').filter((w) => w.length > 2 && !SKIP.has(w))
  return words.length > 0 && words.every((w) => h.includes(w))
}

/** 跟读结果展示文案，例如「系统听成了：Zug。和这个词比较接近。」 */
export function heardNote(target: string, heard: string): string {
  const text = heard.trim()
  if (!text) return '没有听到内容。再听一遍跟着读，或点「我读完了」。'
  if (shadowMatch(target, text)) return `系统听成了：${text}。和这个词比较接近。`
  return `系统听成了：${text}。听起来还不太像，再听一遍跟着读。`
}

import { normalizeDe } from './goldlist'

const SKIP = new Set(['der', 'die', 'das', 'ein', 'eine', 'und'])

/**
 * 跟读比对专用。大小写在这里丢掉（Zug、zug、ZUG 相同）。
 * 变音、ß/ss、空格仍走 normalizeDe。展示用的转写不经过这个函数。
 * 打字评分用 transcribed()，那里大小写必须保留，不要改成共用这一套。
 */
function norm(s: string): string {
  return normalizeDe(s.toLowerCase())
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** 跟读识别结果是否和词条大体一致。宽松比对，不拿来当考试，也不分大小写。 */
export function shadowMatch(target: string, heard: string): boolean {
  const t = norm(target)
  const h = norm(heard)
  if (!t || !h) return false
  if (h.includes(t) || t.includes(h)) return true
  const words = t.split(' ').filter((w) => w.length > 2 && !SKIP.has(w))
  return words.length > 0 && words.every((w) => h.includes(w))
}

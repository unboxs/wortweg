import { normalizeDe } from './goldlist'

const SKIP = new Set(['der', 'die', 'das', 'ein', 'eine', 'und'])

/**
 * 跟读比对专用规范化：一律小写，去掉全部标点，再压空白。
 * 变音和 ß 仍走已有的 normalizeDe（Straße / strasse 继续算接近）。
 * 标点是删掉而不是换成空格，所以 geht's → gehts。
 * 打字评分用 transcribed()，那里大小写必须保留，不要改成共用这一套。
 */
export function normalizeShadowText(s: string): string {
  return normalizeDe(s.toLowerCase())
    .replace(/[\p{P}\p{S}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** 跟读识别结果是否和词条大体一致。宽松比对，不拿来当考试，也不分大小写。 */
export function shadowMatch(target: string, heard: string): boolean {
  const t = normalizeShadowText(target)
  const h = normalizeShadowText(heard)
  if (!t || !h) return false
  if (h.includes(t) || t.includes(h)) return true
  // geht's → gehts，另一侧若是 "geht s"，去掉空格后仍应算接近。
  const tTight = t.replace(/ /g, '')
  const hTight = h.replace(/ /g, '')
  if (hTight.includes(tTight) || tTight.includes(hTight)) return true
  const words = t.split(' ').filter((w) => w.length > 2 && !SKIP.has(w))
  return words.length > 0 && words.every((w) => h.includes(w) || hTight.includes(w))
}

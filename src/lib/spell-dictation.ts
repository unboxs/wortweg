import { BANK } from '../data/bank'
import { expandUmlauts, parseNoun } from './exercises'

export const SPELL_LETTER_NAMES: Record<string, string> = {
  a: 'a', b: 'be', c: 'ce', d: 'de', e: 'e', f: 'eff', g: 'ge', h: 'ha',
  i: 'i', j: 'jot', k: 'ka', l: 'el', m: 'em', n: 'en', o: 'o', p: 'pe',
  q: 'ku', r: 'er', s: 'es', t: 'te', u: 'u', v: 'vau', w: 'we', x: 'iks',
  y: 'ypsilon', z: 'zet', ä: 'ä', ö: 'ö', ü: 'ü', ß: 'eszett',
}

export interface SpellQ {
  word: string
  zh: string
}

/** 可拼写：剥冠词后 3–12 纯字母；短语直接丢弃。 */
export function spellable(entry: { german: string; zh: string }): SpellQ | null {
  const noun = parseNoun(entry.german)
  const word = (noun?.base ?? entry.german).trim()
  if (/\s/.test(word)) return null
  if (word.length < 3 || word.length > 12) return null
  if (!/^[a-zA-ZäöüÄÖÜß]+$/.test(word)) return null
  return { word, zh: entry.zh }
}

export function toSpelling(word: string): string[] {
  return [...word.toLowerCase()].map((c) => SPELL_LETTER_NAMES[c] ?? c)
}

/** 字母听写专用：忽略大小写，保留变音/ß 宽松。 */
export function spellMatch(typed: string, german: string): boolean {
  const norm = (s: string) =>
    expandUmlauts(s)
      .toLowerCase()
      .replace(/[^0-9a-z ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  const answer = norm(typed)
  return answer !== '' && answer === norm(german)
}

/** 空格在输入框聚焦时也要能重播（单词听写不需要空格字符）。 */
export function spellSpaceReplaysWhileTyping(targetTag: string | undefined | null): boolean {
  return true
}

export type SpellLengthFilter = 'short' | 'mid' | 'long' | 'all'

export function spellLengthOk(word: string, filter: SpellLengthFilter): boolean {
  const n = word.length
  if (filter === 'short') return n <= 5
  if (filter === 'mid') return n >= 6 && n <= 8
  if (filter === 'long') return n >= 9
  return true
}

export function preferShorterSpellPool(pool: SpellQ[]): SpellQ[] {
  const short = pool.filter((q) => q.word.length <= 6)
  return short.length >= 3 ? short : pool
}


const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)]

export function pickSpellQuestion(masteredPool: SpellQ[], length: SpellLengthFilter = 'all'): SpellQ {
  const pool = preferShorterSpellPool(masteredPool.filter((q) => spellLengthOk(q.word, length)))
  if (pool.length > 0) return pick(pool)
  const a1 = BANK.find((c) => c.id === 'a1')
  const fromA1 = (a1?.entries ?? [])
    .map(spellable)
    .filter((x): x is SpellQ => x !== null && spellLengthOk(x.word, length === 'all' ? 'short' : length))
  if (fromA1.length > 0) return pick(fromA1)
  const cat = pick(BANK)
  const candidates = cat.entries
    .map(spellable)
    .filter((x): x is SpellQ => x !== null && spellLengthOk(x.word, length))
  return candidates.length > 0 ? pick(candidates) : { word: 'Apfel', zh: '苹果' }
}

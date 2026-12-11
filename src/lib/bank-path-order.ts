import type { BankCategory } from '../types'
import { bankLearnedKey } from './bank-learned'
import type { BankWordRef } from './bank-vocab-round'

export const BANK_PATH_CHAPTER_NEW_SIZE = 20

/**
 * Normalized heads (article-stripped, lowercased) that must NOT be treated as
 * compounds even though they are mechanically splittable into bank lemmas.
 */
export const BANK_PATH_COMPOUND_FALSE_POSITIVES: readonly string[] = [
  'programm',
  'gehalt',
  'nachbar',
  'besteck',
  'unternehmen',
  'donnerstag',
  'freitag',
  'sonntag',
  'vielleicht',
]

const ARTICLE_RE = /^(?:der|die|das|ein|eine)\s+/i
const CONNECTORS = ['', 's', 'es', 'n', 'en', 'e', 'er'] as const

export function stripBankArticle(german: string): string {
  return german.trim().replace(ARTICLE_RE, '')
}

export function normalizeBankHead(german: string): string {
  return stripBankArticle(german).toLowerCase()
}

export interface BankPathWord extends BankWordRef {
  /** 0-based position in the final ordered unique word list */
  orderIndex: number
}

export interface BankPathChapter {
  /** 1-based chapter number */
  chapter: number
  newWords: BankPathWord[]
}

function stemOf(lemma: string): string | null {
  if (lemma.length >= 4 && lemma.endsWith('en')) return lemma.slice(0, -2)
  if (lemma.length >= 3 && lemma.endsWith('n')) return lemma.slice(0, -1)
  return null
}

function isBankPart(part: string, lemmaSet: Set<string>): boolean {
  if (lemmaSet.has(part)) return true
  // Stem rule: a part may match a bank infinitive with trailing -en/-n removed
  // (wohnen -> wohn, waschen -> wasch). Short parts only count as exact lemmas.
  if (part.length < 3) return false
  for (const lemma of lemmaSet) {
    const stem = stemOf(lemma)
    if (stem !== null && stem === part) return true
  }
  return false
}

function searchParts(
  s: string,
  isFirst: boolean,
  lemmaSet: Set<string>,
): string[] | null {
  // Deterministic left-greedy longest-part search.
  for (let len = s.length; len >= 1; len--) {
    const part = s.slice(0, len)
    const isFinal = len === s.length
    if (isFirst && isFinal) continue // the whole head itself is not a split
    if (!isBankPart(part, lemmaSet)) continue
    if (isFinal) return [part]
    for (const connector of CONNECTORS) {
      if (connector !== '' && !s.startsWith(connector, len)) continue
      const rest = s.slice(len + connector.length)
      if (rest.length === 0) continue
      const tail = searchParts(rest, false, lemmaSet)
      if (tail) return [part, ...tail]
    }
  }
  return null
}

/**
 * Try to split a single-token head into 2+ parts, each of which is a bank
 * lemma (or the stem of a bank infinitive). Fugenlaute (s/es/n/en/e/er) are
 * allowed between parts. Returns null when no valid split exists.
 */
export function findCompoundParts(
  head: string,
  lemmaSet: Set<string>,
): string[] | null {
  if (head.length < 4 || head.includes(' ')) return null
  const parts = searchParts(head, true, lemmaSet)
  return parts && parts.length >= 2 ? parts : null
}

/**
 * Topological sort by dependencies; ties keep base orderIndex. Cycles are
 * broken by emitting the remaining word with the smallest base orderIndex
 * (i.e. dropping the edge that would violate base order).
 */
export function bankPathTopoSort(
  count: number,
  deps: ReadonlyArray<ReadonlySet<number> | undefined>,
): number[] {
  const remaining: number[] = []
  for (let i = 0; i < count; i++) remaining.push(i)
  const emitted = new Set<number>()
  const out: number[] = []
  while (remaining.length > 0) {
    let pick = 0
    let ready = false
    for (let i = 0; i < remaining.length; i++) {
      const idx = remaining[i]
      const d = deps[idx]
      let ok = true
      if (d) {
        for (const dep of d) {
          if (dep !== idx && !emitted.has(dep)) {
            ok = false
            break
          }
        }
      }
      if (ok) {
        pick = i
        ready = true
        break
      }
    }
    if (!ready) pick = 0 // cycle: keep base order, drop violating edge
    const [idx] = remaining.splice(pick, 1)
    emitted.add(idx)
    out.push(idx)
  }
  return out
}

export function buildBankPathOrder(categories: BankCategory[]): BankPathWord[] {
  // Dedup: walk categories then entries, unique by normalized head, keep first.
  const base: BankWordRef[] = []
  const seen = new Set<string>()
  for (const category of categories) {
    for (const entry of category.entries) {
      const german = entry.german
      if (!german || !entry.zh) continue
      const head = normalizeBankHead(german)
      if (!head || seen.has(head)) continue
      seen.add(head)
      base.push({
        key: bankLearnedKey(category.id, german),
        categoryId: category.id,
        german,
        zh: entry.zh,
        example: entry.example,
      })
    }
  }

  const lemmaIndex = new Map<string, number>()
  base.forEach((w, i) => lemmaIndex.set(normalizeBankHead(w.german), i))
  const lemmaSet = new Set(lemmaIndex.keys())

  function resolveLemmaIndex(part: string): number | undefined {
    const direct = lemmaIndex.get(part)
    if (direct !== undefined) return direct
    if (part.length < 3) return undefined
    for (const [lemma, index] of lemmaIndex) {
      const stem = stemOf(lemma)
      if (stem !== null && stem === part) return index
    }
    return undefined
  }

  const deps: Set<number>[] = base.map(() => new Set<number>())
  base.forEach((w, i) => {
    const headNorm = normalizeBankHead(w.german)
    if (BANK_PATH_COMPOUND_FALSE_POSITIVES.includes(headNorm)) return
    let parts: string[] | null = null
    if (headNorm.includes(' ')) {
      parts = headNorm
        .split(/\s+/)
        .map((token) => normalizeBankHead(token).replace(/[^\p{L}\p{M}]/gu, ''))
        .filter((token) => token.length > 0)
    } else {
      parts = findCompoundParts(headNorm, lemmaSet)
    }
    if (!parts) return
    for (const part of parts) {
      const target = resolveLemmaIndex(part)
      if (target === undefined || target === i) continue
      deps[i].add(target)
    }
  })

  const topo = bankPathTopoSort(base.length, deps)
  return topo.map((baseIdx, orderIndex) => ({ ...base[baseIdx], orderIndex }))
}

export function buildBankPathChapters(
  ordered: BankPathWord[],
  size = BANK_PATH_CHAPTER_NEW_SIZE,
): BankPathChapter[] {
  if (ordered.length === 0) return []
  const chapters: BankPathChapter[] = []
  for (let i = 0; i < ordered.length; i += size) {
    chapters.push({
      chapter: chapters.length + 1,
      newWords: ordered.slice(i, i + size),
    })
  }
  return chapters
}

export function bankPathFromCategories(
  categories: BankCategory[],
  size = BANK_PATH_CHAPTER_NEW_SIZE,
): BankPathChapter[] {
  return buildBankPathChapters(buildBankPathOrder(categories), size)
}

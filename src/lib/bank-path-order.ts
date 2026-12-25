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
  // Letter-coincidence splits that must never delay a word:
  // einsteigen is ein + steigen, not einst + eigen.
  'einsteigen',
  // der Reisende is the participle of reisen, not Reis + Ende.
  'reisende',
  // nachteilig is Nachteil + -ig, not Nacht + eilig.
  'nachteilig',
  // romantisch is a loanword, not Roman + Tisch.
  'romantisch',
  // Zeitspanne is Zeit + Spanne (Spanne is not a bank lemma; zeit + panne
  // is a pure letter coincidence).
  'zeitspanne',
  // Darsteller is dar + stellen (verb), not dar + Teller.
  'darsteller',
  // Auslandseinsatz is Ausland + Einsatz, not ausland + sein + satz.
  'auslandseinsatz',
  // Wanderweg is wandern + Weg, not Wand + Weg.
  'wanderweg',
  // Führerschein is Führer + Schein; the detected split führ + erschein
  // (stem of erscheinen) is a letter coincidence.
  'führerschein',
  // Wartehalle/Warteschlange/Wartezeit derive from warten, not der Wart.
  'wartehalle',
  'warteschlange',
  'wartezeit',
  // Ratenzahlung is Rate + Zahlung, not raten (to guess) + Zahlung.
  'ratenzahlung',
  // vorhersagen is vor + sagen/her+sagen, not vorher + sagen.
  'vorhersagen',
  // "Windrat" (bank typo for Windrad) must not split as Wind + Rat.
  'windrat',
  // Hochzeit (wedding) cannot be derived from hoch + Zeit.
  'hochzeit',
  // großzügig: zügig (swift) does not help derive the meaning.
  'großzügig',
  // Wahrzeichen (landmark) is not wahr + Zeichen.
  'wahrzeichen',
]

const ARTICLE_RE = /^(?:der|die|das|ein|eine)\s+/i
const CONNECTORS = ['', 's', 'es', 'n', 'en', 'e', 'er'] as const

/**
 * Minimum length of any compound part. Prevents loose splits such as
 * "das Wasser" -> was + er or "der Eingang" -> ei + gang.
 */
export const BANK_PATH_MIN_PART_LENGTH = 3

/**
 * Pronouns and articles must never be treated as compound parts (e.g. "er" in
 * Kritiker/Ordner, "ei"/"ein" in Einkommen/Einreise, "sie" in Eisenbahn).
 */
export const BANK_PATH_BLOCKED_PARTS: readonly string[] = [
  'ich',
  'du',
  'er',
  'sie',
  'es',
  'wir',
  'ihr',
  'mich',
  'dich',
  'ihn',
  'uns',
  'euch',
  'mir',
  'dir',
  'ihm',
  'ihnen',
  'der',
  'die',
  'das',
  'ein',
  'eine',
  'den',
  'dem',
  'des',
  // Prepositions and other function words must never be compound parts
  // (e.g. "bei" in Beispiel, "mit" in Mittag, "nach" in Nachbar).
  'bei',
  'mit',
  'von',
  'vom',
  'zum',
  'zur',
  'vor',
  'nach',
  'für',
  'über',
  'unter',
  'ohne',
  'gegen',
  'seit',
  'ab',
  // Separable-verb particles and verb prefixes must never be treated as
  // compound parts. Simon's rule is about compounds whose meaning can be
  // derived from simpler bank words; aufstehen, ausgehen, darstellen,
  // durchaus, weitaus, aufrichtig, ausgelassen, aufzug, Aufsatz etc. must
  // not be delayed merely because auf/aus/durch/dar can be split off.
  // Prefer missing a compound over a false delay.
  'auf',
  'aus',
  'dar',
  'durch',
  'ent',
  'fort',
  'hin',
  'her',
  'nieder',
  'wieder',
  'zurück',
  // Suffixes that coincide with bank lemmas must never be compound parts:
  // -bar (dankbar, scheinbar vs. bar = cash), -haft (dauerhaft, ernsthaft
  // vs. Haft = custody), -weise (normalerweise, sichtweise vs. weise =
  // wise). These are derivational suffixes, not compounds.
  'bar',
  'haft',
  'weise',
]

/**
 * Greek/Latin prefix-like elements that may coincide with bank lemmas
 * (e.g. "dia" in Diagramm) but do not help derive the compound's meaning.
 */
export const BANK_PATH_PREFIX_LIKE_PARTS: readonly string[] = [
  'dia',
  'geo',
  'auto',
  'foto',
  'tele',
  'anti',
  'bio',
  'mono',
  'poly',
  'para',
  'peri',
  'mega',
]

const BLOCKED_PARTS = new Set<string>([
  ...BANK_PATH_BLOCKED_PARTS,
  ...BANK_PATH_PREFIX_LIKE_PARTS,
])



export function stripBankArticle(german: string): string {
  return german.trim().replace(ARTICLE_RE, '')
}

export function normalizeBankHead(german: string): string {
  return stripBankArticle(german).toLowerCase()
}

export interface BankPathWord extends BankWordRef {
  /** 0-based position in the final ordered unique word list */
  orderIndex: number
  /**
   * All bankLearnedKey values (across categories) whose normalized head equals
   * this word's head, including the kept first-occurrence key.
   */
  aliasKeys?: string[]
}

export interface BankPathChapter {
  /** 1-based chapter number */
  chapter: number
  newWords: BankPathWord[]
}

function stemOf(lemma: string): string | null {
  // Only infinitives on -en are reduced (wohnen -> wohn, waschen -> wasch).
  // A bare trailing -n is NOT stripped, otherwise "denn" would yield the part
  // "den" and "werden" would split as wer + den.
  // Stems shorter than 4 letters (sehen -> seh, geben -> geb) are rejected:
  // they only produce false splits such as Sehnsucht and gebrauchen.
  if (lemma.length >= 6 && lemma.endsWith('en')) return lemma.slice(0, -2)
  return null
}

function isBlockedPart(part: string): boolean {
  return BLOCKED_PARTS.has(part)
}

/**
 * COM-41: stems (infinitive minus -en) are precomputed once per lemma set and
 * cached by set identity, so isBankPart no longer scans the whole lemma set
 * for every candidate part. Results are identical to the old per-part scan.
 */
const stemSetCache = new WeakMap<object, Set<string>>()

function stemsForLemmaSet(lemmaSet: Set<string>): Set<string> {
  const cached = stemSetCache.get(lemmaSet)
  if (cached) return cached
  const stems = new Set<string>()
  for (const lemma of lemmaSet) {
    const stem = stemOf(lemma)
    if (stem !== null) stems.add(stem)
  }
  stemSetCache.set(lemmaSet, stems)
  return stems
}

function isBankPart(part: string, lemmaSet: Set<string>): boolean {
  if (part.length < BANK_PATH_MIN_PART_LENGTH) return false
  if (isBlockedPart(part)) return false
  if (lemmaSet.has(part)) return true
  // Stem rule: a part may match a bank infinitive with trailing -en removed
  // (wohnen -> wohn, waschen -> wasch).
  return stemsForLemmaSet(lemmaSet).has(part)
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
 * lemma (or the stem of a bank infinitive). Every part is at least
 * {@link BANK_PATH_MIN_PART_LENGTH} letters and no part is a pronoun or
 * article. Fugenlaute (s/es/n/en/e/er) are allowed between parts. Returns
 * null when no valid split exists.
 */
export function findCompoundParts(
  head: string,
  lemmaSet: Set<string>,
): string[] | null {
 if (head.length < BANK_PATH_MIN_PART_LENGTH * 2 || head.includes(' ')) {
   return null
 }
  const parts = searchParts(head, true, lemmaSet)
  if (!parts || parts.length < 2) return null
  // Conservative stem rule: when any part is only the stem of an infinitive
  // (wohnen -> wohn, waschen -> wasch), every part must be at least 4
  // letters. This keeps Wohnzimmer and Waschmaschine while rejecting splits
  // like Denkmal (denk + mal) whose short tail does not help derive the
  // meaning.
  const hasStemPart = parts.some((part) => !lemmaSet.has(part))
  if (hasStemPart && parts.some((part) => part.length < 4)) return null
  return parts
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
 const aliasMap = new Map<string, string[]>()
  const seen = new Set<string>()
  for (const category of categories) {
    for (const entry of category.entries) {
      const german = entry.german
      if (!german || !entry.zh) continue
      const head = normalizeBankHead(german)
      if (!head) continue
      const key = bankLearnedKey(category.id, german)
      const aliases = aliasMap.get(head)
      if (aliases) {
        if (!aliases.includes(key)) aliases.push(key)
      } else {
        aliasMap.set(head, [key])
      }
      if (seen.has(head)) continue
      seen.add(head)
      base.push({
        key,
        categoryId: category.id,
        german,
        zh: entry.zh,
        plural: entry.plural,
        level: entry.level,
        example: entry.example,
      })
    }
  }

  // 按级别排序（稳定）：A1 → A2 → B1（走遍德国笔记）→ 其余主题词（B1–B2）→ 教材附录。
  // 原顺序是数据来源顺序，A1 教材词会被排到 B1 抽象词之后。
  const levelRank = (w: BankWordRef): number => {
    const lv = (w.level ?? '').toUpperCase()
    if (lv.startsWith('A1')) return 0
    if (lv.startsWith('A2')) return 1
    if (lv.startsWith('B1')) return 2
    if (lv.startsWith('B2')) return 3
    if (w.categoryId === 'a1' || w.categoryId === 'garden-a1') return 0
    if (w.categoryId === 'a2' || w.categoryId === 'garden-a2') return 1
    if (w.categoryId === 'garden-b1') return 2
    if (w.categoryId.startsWith('jc')) return 4
    return 3
  }
  base.sort((a, b) => levelRank(a) - levelRank(b))

  const lemmaIndex = new Map<string, number>()
  base.forEach((w, i) => lemmaIndex.set(normalizeBankHead(w.german), i))
  const lemmaSet = new Set(lemmaIndex.keys())
  // COM-41: precompute stem -> index once (first lemma wins, matching the old
  // insertion-order scan) instead of scanning every lemma per part.
  const stemIndex = new Map<string, number>()
  lemmaIndex.forEach((index, lemma) => {
    const stem = stemOf(lemma)
    if (stem !== null && !stemIndex.has(stem)) stemIndex.set(stem, index)
  })

  function resolveLemmaIndex(part: string): number | undefined {
    const direct = lemmaIndex.get(part)
    if (direct !== undefined) return direct
   if (part.length < BANK_PATH_MIN_PART_LENGTH) return undefined
   if (isBlockedPart(part)) return undefined
    return stemIndex.get(part)
  }

  const deps: Set<number>[] = base.map(() => new Set<number>())
  base.forEach((w, i) => {
    const headNorm = normalizeBankHead(w.german)
    if (BANK_PATH_COMPOUND_FALSE_POSITIVES.includes(headNorm)) return
    let parts: string[] | null = null
    if (headNorm.includes(' ')) {
      parts = headNorm
       // Phrase tokens: ignore pronouns/articles and tokens shorter than 3.
        .split(/\s+/)
        .map((token) => normalizeBankHead(token).replace(/[^\p{L}\p{M}]/gu, ''))
       .filter(
         (token) =>
           token.length >= BANK_PATH_MIN_PART_LENGTH && !isBlockedPart(token),
       )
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
  return topo.map((baseIdx, orderIndex) => ({
    ...base[baseIdx],
    orderIndex,
    aliasKeys: aliasMap.get(normalizeBankHead(base[baseIdx].german)) ?? [
      base[baseIdx].key,
    ],
  }))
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

/**
 * COM-41: the compound ordering pass is expensive (~1s on the full bank), so
 * results are cached by categories-array identity and chapter size. Re-entering
 * the bank tab reuses the computed chapters; the ordering itself is unchanged.
 */
const bankPathChapterCache = new Map<number, WeakMap<object, BankPathChapter[]>>()

export function bankPathFromCategories(
  categories: BankCategory[],
  size = BANK_PATH_CHAPTER_NEW_SIZE,
): BankPathChapter[] {
  let bySize = bankPathChapterCache.get(size)
  if (!bySize) {
    bySize = new WeakMap<object, BankPathChapter[]>()
    bankPathChapterCache.set(size, bySize)
  }
  const cached = bySize.get(categories)
  if (cached) return cached
  const chapters = buildBankPathChapters(buildBankPathOrder(categories), size)
  bySize.set(categories, chapters)
  return chapters
}

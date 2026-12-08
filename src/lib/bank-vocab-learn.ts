/**
 * 背单词 · 先学后测流水线（COM-29）
 *
 * 1) 学习轮 1 · 有序（分类顺序）认识/不认识
 * 2) 学习轮 2 · 无序（同批打乱）
 * 3) 错词过滤再过 2 遍（filter1 / filter2）
 * 4) 过滤结果：学会 / 不会；仅学会的写入 wortweg-bank-learned-v1
 * 5) 然后才解锁连线/翻译/补词/默写测试
 *
 * Mark learned only after learn+filter clear as known (not when opening a category).
 */
import type { BankCategory } from '../types'
import { bankLearnedKey, type BankLearnedKey } from './bank-learned'
import {
  BANK_ROUND_SIZE,
  type BankRoundStep,
  type BankWordRef,
} from './bank-vocab-round'

function shuffleWith<T>(arr: T[], rng: () => number = Math.random): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function toRef(categoryId: string, e: { german: string; zh: string; example?: string }): BankWordRef {
  return {
    key: bankLearnedKey(categoryId, e.german),
    categoryId,
    german: e.german.trim(),
    zh: e.zh.trim(),
    example: e.example?.trim() || undefined,
  }
}

export type LearnPhase = 'learn1' | 'learn2' | 'filter1' | 'filter2' | 'summary' | 'test'

export type LearnPhaseChip =
  | '学习 1/2 · 有序'
  | '学习 2/2 · 无序'
  | '错词复习 1/2'
  | '错词复习 2/2'
  | '过滤结果'
  | '测试'

export function phaseChip(phase: LearnPhase): LearnPhaseChip {
  switch (phase) {
    case 'learn1':
      return '学习 1/2 · 有序'
    case 'learn2':
      return '学习 2/2 · 无序'
    case 'filter1':
      return '错词复习 1/2'
    case 'filter2':
      return '错词复习 2/2'
    case 'summary':
      return '过滤结果'
    case 'test':
      return '测试'
  }
}

/** Prefer unseen in category order; fill with learned (also order) if needed. */
export function pickLearnBatch(
  category: BankCategory,
  learned: Set<BankLearnedKey>,
  size = BANK_ROUND_SIZE,
): { words: BankWordRef[]; reviewMode: boolean } {
  const all = category.entries
    .map((e) => toRef(category.id, e))
    .filter((w) => w.german && w.zh)
  const unseen = all.filter((w) => !learned.has(w.key))
  const seen = all.filter((w) => learned.has(w.key))
  if (unseen.length >= size) {
    return { words: unseen.slice(0, size), reviewMode: false }
  }
  const fill = seen.slice(0, Math.max(0, size - unseen.length))
  const words = [...unseen, ...fill]
  return { words, reviewMode: unseen.length === 0 && words.length > 0 }
}

/** Round 1: preserve input order. */
export function orderedLearnQueue(words: BankWordRef[]): BankWordRef[] {
  return [...words]
}

/** Round 2: permutation of the same batch. */
export function shuffledLearnQueue(words: BankWordRef[], rng: () => number = Math.random): BankWordRef[] {
  return shuffleWith(words, rng)
}

/**
 * Weak = marked 不认识 on either learn pass (or explicitly unknown).
 * `marks` maps key → true if 认识, false if 不认识. Missing keys treated as unknown.
 */
export function weakQueueFromMarks(
  words: BankWordRef[],
  marks: ReadonlyMap<BankLearnedKey, boolean>,
): BankWordRef[] {
  return words.filter((w) => marks.get(w.key) !== true)
}

/** Merge two mark maps: known only if BOTH passes marked known (when present). */
export function mergeLearnMarks(
  a: ReadonlyMap<BankLearnedKey, boolean>,
  b: ReadonlyMap<BankLearnedKey, boolean>,
  keys: BankLearnedKey[],
): Map<BankLearnedKey, boolean> {
  const out = new Map<BankLearnedKey, boolean>()
  for (const k of keys) {
    const ak = a.get(k)
    const bk = b.get(k)
    // Prefer: still weak if marked 不认识 on either round
    const known = ak === true && bk === true
    out.set(k, known)
  }
  return out
}

/**
 * After filter passes: start from weak set; each pass updates marks.
 * Final known = marked 认识 on the last filter pass that included the word;
 * if a word was never weak, it stays known.
 */
export function partitionAfterFilters(
  words: BankWordRef[],
  learnMarks: ReadonlyMap<BankLearnedKey, boolean>,
  filter1: ReadonlyMap<BankLearnedKey, boolean>,
  filter2: ReadonlyMap<BankLearnedKey, boolean>,
): { known: BankWordRef[]; unknown: BankWordRef[] } {
  const known: BankWordRef[] = []
  const unknown: BankWordRef[] = []
  for (const w of words) {
    const learnedOk = learnMarks.get(w.key) === true
    if (learnedOk) {
      known.push(w)
      continue
    }
    // Was weak after learn; check filter outcomes
    const f1 = filter1.get(w.key)
    const f2 = filter2.has(w.key) ? filter2.get(w.key) : undefined
    // If cleared on filter1 and never needed filter2 → known
    // If went to filter2 → must be 认识 on filter2
    let ok = false
    if (f2 !== undefined) {
      ok = f2 === true
    } else if (f1 !== undefined) {
      ok = f1 === true
    }
    if (ok) known.push(w)
    else unknown.push(w)
  }
  return { known, unknown }
}

/** Tests must not run until learn + filter pipeline finished (summary reached). */
export function testsUnlocked(phase: LearnPhase): boolean {
  return phase === 'summary' || phase === 'test'
}

export function nextPhaseAfterLearnMarks(
  phase: 'learn1' | 'learn2' | 'filter1' | 'filter2',
  weakRemaining: BankWordRef[],
): LearnPhase {
  if (phase === 'learn1') return 'learn2'
  if (phase === 'learn2') {
    return weakRemaining.length > 0 ? 'filter1' : 'summary'
  }
  if (phase === 'filter1') {
    return weakRemaining.length > 0 ? 'filter2' : 'summary'
  }
  return 'summary'
}

/** Build test drills for a word list (reuse bank-vocab-round builders via lazy import shape). */
export function buildTestStepsForWords(
  words: BankWordRef[],
  rng: () => number = Math.random,
): BankRoundStep[] {
  // Local copy of rotating drills so learn module does not force buildBankRound pick.
  const steps: BankRoundStep[] = []
  if (words.length >= 2) {
    const matchWords = words.slice(0, Math.min(8, Math.max(4, words.length)))
    const pairs = matchWords.map((w, i) => ({
      id: w.key || String(i),
      german: w.german,
      zh: w.zh,
    }))
    const seenZh = new Set<string>()
    const uniquePairs = pairs.filter((p) => {
      if (seenZh.has(p.zh)) return false
      seenZh.add(p.zh)
      return true
    })
    if (uniquePairs.length >= 2) {
      steps.push({
        kind: 'match',
        words: matchWords.filter((w) => uniquePairs.some((p) => p.german === w.german)),
        pairs: uniquePairs,
      })
    }
  }

  const kinds = ['translate-mc', 'dictation', 'cloze', 'translate-write'] as const
  words.forEach((word, i) => {
    const kind = kinds[i % kinds.length]
    if (kind === 'translate-mc') {
      const others = shuffleWith(
        words.filter((w) => w.zh !== word.zh),
        rng,
      )
      const opts = shuffleWith([word.zh, ...others.slice(0, 3).map((w) => w.zh)], rng)
      steps.push({
        kind: 'translate-mc',
        word,
        promptDe: word.german,
        optionsZh: [...new Set(opts)].slice(0, 4),
        answerZh: word.zh,
      })
    } else if (kind === 'translate-write') {
      steps.push({
        kind: 'translate-write',
        word,
        promptZh: word.zh,
        answerDe: word.german,
      })
    } else if (kind === 'cloze') {
      const ex = word.example
      if (ex && ex.includes(word.german)) {
        const display = ex.replace(word.german, '____')
        if (display !== ex) {
          steps.push({
            kind: 'cloze',
            word,
            display,
            hint: word.zh,
            answer: word.german,
          })
          return
        }
      }
      const g = word.german
      if (g.length >= 3) {
        const display = g.slice(0, 1) + '_'.repeat(Math.max(1, g.length - 2)) + g.slice(-1)
        steps.push({
          kind: 'cloze',
          word,
          display: `${display}（${g.length} 个字母）`,
          hint: word.zh,
          answer: g,
        })
      } else {
        steps.push({
          kind: 'dictation',
          word,
          promptZh: word.zh,
          answerDe: word.german,
          speakText: word.german,
        })
      }
    } else {
      steps.push({
        kind: 'dictation',
        word,
        promptZh: word.zh,
        answerDe: word.german,
        speakText: word.german,
      })
    }
  })
  return steps
}

export interface LearnSessionStart {
  categoryId: string
  categoryName: string
  words: BankWordRef[]
  reviewMode: boolean
  learn1Queue: BankWordRef[]
  learn2Queue: BankWordRef[]
}

export function startLearnSession(
  category: BankCategory,
  learned: Set<BankLearnedKey>,
  size = BANK_ROUND_SIZE,
  rng: () => number = Math.random,
): LearnSessionStart | null {
  const { words, reviewMode } = pickLearnBatch(category, learned, size)
  if (words.length === 0) return null
  return {
    categoryId: category.id,
    categoryName: category.name,
    words,
    reviewMode,
    learn1Queue: orderedLearnQueue(words),
    learn2Queue: shuffledLearnQueue(words, rng),
  }
}

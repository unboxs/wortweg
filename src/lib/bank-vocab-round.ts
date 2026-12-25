/** 背单词一轮：挑最多 10 个词，轮转 翻译 / 连线 / 补词 / 默写。 */
import type { BankCategory, BankEntry } from '../types'
import { bankLearnedKey, type BankLearnedKey } from './bank-learned'
import type { BankLetterGapStep } from './bank-letter-gap'

function shuffleWith<T>(arr: T[], rng: () => number = Math.random): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export const BANK_ROUND_SIZE = 10

export type BankDrillKind = 'translate-mc' | 'translate-write' | 'cloze' | 'dictation' | 'match' | 'letter-gap'

export interface BankWordRef {
  key: BankLearnedKey
  categoryId: string
  german: string
  zh: string
  plural?: string
  level?: string
  example?: string
}

export interface BankTranslateMcStep {
  kind: 'translate-mc'
  word: BankWordRef
  /** de→zh multiple choice */
  promptDe: string
  optionsZh: string[]
  answerZh: string
}

export interface BankTranslateWriteStep {
  kind: 'translate-write'
  word: BankWordRef
  promptZh: string
  answerDe: string
}

export interface BankClozeStep {
  kind: 'cloze'
  word: BankWordRef
  display: string
  hint: string
  answer: string
}

export interface BankDictationStep {
  kind: 'dictation'
  word: BankWordRef
  promptZh: string
  answerDe: string
  speakText: string
  /** 听写第二段「选意思」：中文选项（含正确答案，拼对后才出现） */
  optionsZh: string[]
  answerZh: string
}

export interface BankMatchStep {
  kind: 'match'
  words: BankWordRef[]
  pairs: { id: string; german: string; zh: string }[]
}

export type BankRoundStep =
  | BankTranslateMcStep
  | BankTranslateWriteStep
  | BankLetterGapStep
  | BankClozeStep
  | BankDictationStep
  | BankMatchStep

export interface BankRoundPlan {
  categoryId: string
  categoryName: string
  words: BankWordRef[]
  steps: BankRoundStep[]
  /** true when we had to reuse already-learned words */
  reviewMode: boolean
}

function toRef(categoryId: string, e: BankEntry): BankWordRef {
  return {
    key: bankLearnedKey(categoryId, e.german),
    categoryId,
    german: e.german.trim(),
    zh: e.zh.trim(),
    plural: e.plural?.trim() || undefined,
    level: e.level?.trim() || undefined,
    example: e.example?.trim() || undefined,
  }
}

/** Prefer unseen; if fewer than size, fill with learned (review). */
export function pickRoundWords(
  category: BankCategory,
  learned: Set<BankLearnedKey>,
  size = BANK_ROUND_SIZE,
  rng: () => number = Math.random,
): { words: BankWordRef[]; reviewMode: boolean } {
  const all = category.entries
    .map((e) => toRef(category.id, e))
    .filter((w) => w.german && w.zh)
  const unseen = shuffleWith(
    all.filter((w) => !learned.has(w.key)),
    rng,
  )
  const seen = shuffleWith(
    all.filter((w) => learned.has(w.key)),
    rng,
  )
  if (unseen.length >= size) {
    return { words: unseen.slice(0, size), reviewMode: false }
  }
  const need = size - unseen.length
  const fill = seen.slice(0, need)
  const words = shuffleWith([...unseen, ...fill], rng)
  return { words, reviewMode: unseen.length === 0 && words.length > 0 }
}

function distractorZh(target: BankWordRef, pool: BankWordRef[], n: number, rng: () => number): string[] {
  const others = shuffleWith(
    pool.filter((w) => w.zh !== target.zh),
    rng,
  )
  const opts = [target.zh, ...others.slice(0, Math.max(0, n - 1)).map((w) => w.zh)]
  return shuffleWith([...new Set(opts)], rng).slice(0, Math.max(opts.length, 1))
}

function clozeFor(word: BankWordRef): BankClozeStep | null {
  const ex = word.example
  if (ex && ex.includes(word.german)) {
    const display = ex.replace(word.german, '____')
    if (display !== ex) {
      return {
        kind: 'cloze',
        word,
        display,
        hint: word.zh,
        answer: word.german,
      }
    }
  }
  // Letter-gap fallback: hide middle letters
  const g = word.german
  if (g.length < 3) return null
  const mid = Math.max(1, Math.floor(g.length / 2) - 1)
  const display = g.slice(0, 1) + '_'.repeat(Math.max(1, g.length - 2)) + g.slice(-1)
  return {
    kind: 'cloze',
    word,
    display: `${display}（${g.length} 个字母）`,
    hint: word.zh,
    answer: g,
  }
}

const PER_WORD_KINDS: Array<'translate-mc' | 'translate-write' | 'cloze' | 'dictation'> = [
  'translate-mc',
  'dictation',
  'cloze',
  'translate-write',
]

/** Build a Duo-like round: one match batch + per-word rotating drills. */
export function buildBankRound(
  category: BankCategory,
  learned: Set<BankLearnedKey>,
  size = BANK_ROUND_SIZE,
  rng: () => number = Math.random,
): BankRoundPlan | null {
  const { words, reviewMode } = pickRoundWords(category, learned, size, rng)
  if (words.length === 0) return null

  const steps: BankRoundStep[] = []

  // Match with ≥4 when possible, else all available ≥2
  if (words.length >= 2) {
    const matchWords = words.slice(0, Math.min(8, Math.max(4, words.length)))
    const pairs = matchWords.map((w, i) => ({
      id: w.key || String(i),
      german: w.german,
      zh: w.zh,
    }))
    // unique zh required for MatchGame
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

  words.forEach((word, i) => {
    const kind = PER_WORD_KINDS[i % PER_WORD_KINDS.length]
    if (kind === 'translate-mc') {
      steps.push({
        kind: 'translate-mc',
        word,
        promptDe: word.german,
        optionsZh: distractorZh(word, words, 4, rng),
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
      const c = clozeFor(word)
      if (c) steps.push(c)
      else {
        steps.push({
          kind: 'dictation',
          word,
          promptZh: word.zh,
          answerDe: word.german,
          speakText: word.german,
          optionsZh: distractorZh(word, words, 4, rng),
          answerZh: word.zh,
        })
      }
    } else {
      steps.push({
        kind: 'dictation',
        word,
        promptZh: word.zh,
        answerDe: word.german,
        speakText: word.german,
        optionsZh: distractorZh(word, words, 4, rng),
        answerZh: word.zh,
      })
    }
  })

  return {
    categoryId: category.id,
    categoryName: category.name,
    words,
    steps,
    reviewMode,
  }
}

/** Words that should be marked 学过 after a correct primary check. */
export function keysLearnedFromStep(step: BankRoundStep, correct: boolean): BankLearnedKey[] {
  if (!correct) return []
  // COM-37: letter-gap is cued recall — correct answers must not write 已学过.
  if (step.kind === 'letter-gap') return []
  if (step.kind === 'match') return step.words.map((w) => w.key)
  return [step.word.key]
}

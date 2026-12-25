/**
 * 背单词 · 先学后测流水线（COM-29 / COM-34 / t180）
 *
 * 1) 正序（分类顺序）
 * 2) 乱序（同批打乱）
 * 3) 不会的单词 · 正序
 * 4) 不会的单词 · 乱序
 * 5) 不会的单词 · 补字母/补词强化（letter-gap，COM-37）
 * 6) 轮番测试：连线 → 翻译 → 听写 → 补词（认→听音拼→无提示语境产出），每个词都轮到
 *
 * 学习四轮结束不写「已学过」；只有轮番测试答对才写（t180）。letter-gap 答对也不写。
 */
import type { BankCategory } from '../types'
import { bankLearnedKey, type BankLearnedKey } from './bank-learned'
import { buildLetterGapSteps } from './bank-letter-gap'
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

function toRef(categoryId: string, e: { german: string; zh: string; plural?: string; example?: string }): BankWordRef {
  return {
    key: bankLearnedKey(categoryId, e.german),
    categoryId,
    german: e.german.trim(),
    zh: e.zh.trim(),
    plural: e.plural?.trim() || undefined,
    example: e.example?.trim() || undefined,
  }
}

export type LearnPhase = 'learn1' | 'learn2' | 'filter1' | 'filter2' | 'test'

export type LearnPhaseChip =
  | '正序'
  | '乱序'
  | '不会的单词 · 正序'
  | '不会的单词 · 乱序'
  | '测试'

export function phaseChip(phase: LearnPhase): LearnPhaseChip {
  switch (phase) {
    case 'learn1':
      return '正序'
    case 'learn2':
      return '乱序'
    case 'filter1':
      return '不会的单词 · 正序'
    case 'filter2':
      return '不会的单词 · 乱序'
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

/** Filter2 queue: still-weak words, shuffled (t180: 第二遍错词要打乱). */
export function shuffledFilterQueue(words: BankWordRef[], rng: () => number = Math.random): BankWordRef[] {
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

/** Tests run right after the four learning passes (no blocking summary). */
export function testsUnlocked(phase: LearnPhase): boolean {
  return phase === 'test'
}

export function nextPhaseAfterLearnMarks(
  phase: 'learn1' | 'learn2' | 'filter1' | 'filter2',
  weakRemaining: BankWordRef[],
): LearnPhase {
  if (phase === 'learn1') return 'learn2'
  if (phase === 'learn2') {
    return weakRemaining.length > 0 ? 'filter1' : 'test'
  }
  if (phase === 'filter1') {
    return weakRemaining.length > 0 ? 'filter2' : 'test'
  }
  return 'test'
}

/** Build a 补词 step for every word (short words fall back to a letter-count blank). */
function buildClozeStep(word: BankWordRef): BankRoundStep {
  const ex = word.example
  if (ex && ex.includes(word.german)) {
    const display = ex.replace(word.german, '____')
    if (display !== ex) {
      return { kind: 'cloze', word, display, hint: word.zh, answer: word.german }
    }
  }
  const g = word.german
  return {
    kind: 'cloze',
    word,
    display: `____（${g.length} 个字母）`,
    hint: word.zh,
    answer: g,
  }
}

/** Match groups: each <= 8 and (when total >= 2) >= 2 words. */
function planGroupSizes(n: number): number[] {
  if (n < 2) return []
  if (n <= 8) return [n]
  const k = Math.ceil(n / 8)
  const base = Math.floor(n / k)
  const rem = n - base * k
  const sizes: number[] = []
  for (let i = 0; i < k; i++) sizes.push(i < rem ? base + 1 : base)
  return sizes
}

/**
 * Split the pool into 连线 groups covering every word exactly once.
 * Same-zh words are spread across groups (MatchGame needs unique zh per group).
 */
function buildMatchGroups(words: BankWordRef[]): BankWordRef[][] {
  const sizes = planGroupSizes(words.length)
  if (sizes.length === 0) return []
  const groups: BankWordRef[][] = sizes.map(() => [])
  const sorted = [...words].sort((a, b) => a.zh.localeCompare(b.zh))
  for (const w of sorted) {
    let idx = groups.findIndex(
      (g, i) => g.length < (sizes[i] ?? 0) && !g.some((x) => x.zh === w.zh),
    )
    if (idx === -1) {
      idx = groups.findIndex((g, i) => g.length < (sizes[i] ?? 0))
    }
    if (idx === -1) {
      groups.push([w])
      sizes.push(1)
    } else {
      groups[idx]!.push(w)
    }
  }
  // 同义词（两个德语一个中文）无法在同一组里区分，每组按中文去重后再判断是否够 2 对；
  // 被去掉的词仍会在翻译/听写/补词步里出现。
  return groups
    .map((g) => {
      const seen = new Set<string>()
      return g.filter((w) => {
        const zh = w.zh.trim()
        if (seen.has(zh)) return false
        seen.add(zh)
        return true
      })
    })
    .filter((g) => g.length >= 2)
}

/**
 * t180 轮番测试：每个词都轮到 连线 → 翻译 → 听写 → 补词（先绑定后无提示产出）。
 * Steps are built in blocks: 补词 for all, 连线 groups for all,
 * 翻译 for all, 默写 for all.
 */
/**
 * COM-37: after the four learning passes, reinforce still-unknown words with
 * letter/word gaps, then run the rotating tests. Empty unknown → same as today.
 */
export function buildPostLearnSteps(
  sessionWords: BankWordRef[],
  unknownAfterLearning: BankWordRef[],
  rng: () => number = Math.random,
): BankRoundStep[] {
  return [...buildLetterGapSteps(unknownAfterLearning), ...buildTestStepsForWords(sessionWords, rng)]
}

/** 中文四选一：正确答案 + 池内其他词的释义（去重打乱）。 */
function optionsZhFor(word: BankWordRef, pool: BankWordRef[], rng: () => number): string[] {
  const others = shuffleWith(
    pool.filter((w) => w.key !== word.key && w.zh !== word.zh),
    rng,
  )
  const opts = shuffleWith([word.zh, ...others.slice(0, 3).map((w) => w.zh)], rng)
  return [...new Set(opts)].slice(0, 4)
}

export function buildTestStepsForWords(
  words: BankWordRef[],
  rng: () => number = Math.random,
): BankRoundStep[] {
  const steps: BankRoundStep[] = []
  // 顺序按「绑定→产出」递进：连线（认）→ 翻译选中文（认）→ 听写（听音拼+选义）→ 补词（无发音、纯语境产出，放最后）
  // 1) 连线 groups covering every word
  for (const group of buildMatchGroups(words)) {
    const pairs = group.map((w, i) => ({
      id: w.key || String(i),
      german: w.german,
      zh: w.zh,
    }))
    steps.push({ kind: 'match', words: group, pairs })
  }
  // 2) 翻译 · 选中文 for every word (distractors from the pool)
  for (const word of words) {
    steps.push({
      kind: 'translate-mc',
      word,
      promptDe: word.german,
      optionsZh: optionsZhFor(word, words, rng),
      answerZh: word.zh,
    })
  }
  // 3) 听写 for every word：听发音拼词 → 选意思（两段都对才算过）
  for (const word of words) {
    steps.push({
      kind: 'dictation',
      word,
      promptZh: word.zh,
      answerDe: word.german,
      speakText: word.german,
      optionsZh: optionsZhFor(word, words, rng),
      answerZh: word.zh,
    })
  }
  // 4) 补词 for every word（例句语境 + 中文提示、无发音：含义→词形的最终绑定检验）
  for (const word of words) steps.push(buildClozeStep(word))
  return steps
}

const RETRY_CYCLE = ['dictation', 'cloze', 'translate-mc'] as const

/**
 * 错题重试步：换一种题型再测同一词（干扰项仍从本轮词池取）。
 * failedKind 决定轮换起点；未知题型从 dictation 起。
 */
export function buildSingleRetryStep(
  word: BankWordRef,
  pool: BankWordRef[],
  failedKind: string,
  rng: () => number = Math.random,
): BankRoundStep {
  const i = RETRY_CYCLE.indexOf(failedKind as (typeof RETRY_CYCLE)[number])
  const kind = RETRY_CYCLE[(i + 1) % RETRY_CYCLE.length]
  if (kind === 'cloze') return buildClozeStep(word)
  if (kind === 'translate-mc') {
    return {
      kind: 'translate-mc',
      word,
      promptDe: word.german,
      optionsZh: optionsZhFor(word, pool.length > 1 ? pool : [word], rng),
      answerZh: word.zh,
    }
  }
  return {
    kind: 'dictation',
    word,
    promptZh: word.zh,
    answerDe: word.german,
    speakText: word.german,
    optionsZh: optionsZhFor(word, pool.length > 1 ? pool : [word], rng),
    answerZh: word.zh,
  }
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

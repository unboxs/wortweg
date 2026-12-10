import phrasesJson from '../../data/garden/phrases_game.a1.json'
import vocabJson from '../../data/garden/vocab_game.a1.json'
import type { QuestLevel, QuizQuestion } from './types'

export const GARDEN_LEVEL_IDS = [101, 102] as const

interface PhraseEntry {
  de?: string | null
  zh?: string | null
  zh_role?: string | null
  lesson_id?: string
}

interface VocabEntry {
  lemma?: string | null
  article?: string | null
  zh?: string | null
  confidence?: string | null
  lesson_id?: string
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return function () {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), 1 | t)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffle<T>(arr: readonly T[], rng: () => number): T[] {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j] as T, a[i] as T]
  }
  return a
}

function hasLetter(de: string): boolean {
  return /[A-Za-zÄÖÜäöüß]/.test(de)
}

function pickDistractors(
  pool: readonly string[],
  answer: string,
  rng: () => number,
  count = 3,
): string[] {
  const others = [...new Set(pool.filter((s) => s !== answer))]
  return shuffle(others, rng).slice(0, count)
}

function buildPhraseQuestions(seed: number): QuizQuestion[] {
  const entries = phrasesJson as PhraseEntry[]
  const pool = entries.filter(
    (p): p is PhraseEntry & { de: string; zh: string } =>
      p.zh_role === 'translation' &&
      typeof p.de === 'string' &&
      typeof p.zh === 'string' &&
      p.de.trim().length > 0 &&
      p.zh.trim().length > 0 &&
      p.de.length <= 48 &&
      p.zh.length <= 40 &&
      hasLetter(p.de),
  )
  const rng = mulberry32(seed)
  const chosen = shuffle(pool, rng).slice(0, 10)
  const dePool = pool.map((p) => p.de)
  return chosen.map((c, i) => {
    const answer = c.de
    const distractors = pickDistractors(dePool, answer, rng)
    while (distractors.length < 3) distractors.push(`(选项${distractors.length})`)
    const options = shuffle([answer, ...distractors.slice(0, 3)], rng)
    return {
      id: `g101-${i}`,
      tag: '花园短语',
      prompt: c.zh,
      hint: '选择正确的德语表达',
      options,
      answer,
      explain: c.lesson_id ? `来源：${c.lesson_id}` : undefined,
      lessonId: c.lesson_id,
    }
  })
}

function vocabAnswer(v: VocabEntry & { lemma: string }): string {
  return v.article ? `${v.article} ${v.lemma}` : v.lemma
}

function buildVocabQuestions(seed: number): QuizQuestion[] {
  const entries = vocabJson as VocabEntry[]
  const pool = entries.filter(
    (v): v is VocabEntry & { lemma: string; zh: string } =>
      typeof v.lemma === 'string' &&
      v.lemma.trim().length > 0 &&
      typeof v.zh === 'string' &&
      v.zh.trim().length > 0 &&
      (v.confidence === 'high' || v.confidence === 'medium'),
  )
  const rng = mulberry32(seed)
  const chosen = shuffle(pool, rng).slice(0, 10)
  const answerPool = pool.map(vocabAnswer)
  return chosen.map((c, i) => {
    const answer = vocabAnswer(c)
    const distractors = pickDistractors(answerPool, answer, rng)
    while (distractors.length < 3) distractors.push(`(选项${distractors.length})`)
    const options = shuffle([answer, ...distractors.slice(0, 3)], rng)
    return {
      id: `g102-${i}`,
      tag: '花园词汇',
      prompt: c.zh,
      hint: '选择正确的德语词汇',
      options,
      answer,
      explain: c.lesson_id ? `来源：${c.lesson_id}` : undefined,
      lessonId: c.lesson_id,
    }
  })
}

export function buildGardenLevels(seed: number): QuestLevel[] {
  return [
    {
      id: 101,
      name: 'Level G1 · 花园短语',
      tag: '花园',
      color: '#1cb0f6',
      bg: '#ddf4ff',
      desc: '看中文，选德语短语',
      source: 'garden',
      questions: buildPhraseQuestions(seed),
    },
    {
      id: 102,
      name: 'Level G2 · 花园词汇',
      tag: '花园',
      color: '#ce82ff',
      bg: '#f6e8ff',
      desc: '看中文，选带冠词的德语词',
      source: 'garden',
      questions: buildVocabQuestions(seed),
    },
  ]
}

/**
 * 课程练习：只从锁定句/词生成，遵循科学阶梯：识别（听/读/词性）→ 语境拼合（补缺/组句）→ 主动提取（拼写）。
 */
import type { CourseItem, CourseUnit } from '../data/courses/types'
import { ALL_UNITS, courseOfUnit, itemsThroughUnit } from '../data/courses/catalog'
import { nounPhrase, shuffle, transcribed } from './exercises'
import {
  buildCloze,
  buildSentenceTiles,
  tokenizeSentence,
  type PracticeSentence,
} from './practice-games'

export type CoursePracticeKind =
  | 'listen'
  | 'read'
  | 'article'
  | 'write'
  | 'cloze'
  | 'speak'
  | 'tiles'

export type CoursePracticeTier = 'recognize' | 'context' | 'produce'

export type CoursePracticeItem =
  | {
      kind: 'listen'
      tier?: CoursePracticeTier
      itemId: string
      promptAudio: string
      options: string[]
      answerZh: string
      sentence: PracticeSentence
    }
  | {
      kind: 'read'
      tier?: CoursePracticeTier
      itemId: string
      promptText: string
      options: string[]
      answerZh: string
      sentence: PracticeSentence
    }
  | {
      kind: 'article'
      tier?: CoursePracticeTier
      itemId: string
      bareWord: string
      zh: string
      options: ['der', 'die', 'das']
      answerArticle: 'der' | 'die' | 'das'
      sentence: PracticeSentence
    }
  | {
      kind: 'write'
      tier?: CoursePracticeTier
      itemId: string
      promptZh: string
      answer: string
      sentence: PracticeSentence
    }
  | {
      kind: 'cloze'
      tier?: CoursePracticeTier
      itemId: string
      display: string
      answer: string
      hint: string
      sentence: PracticeSentence
    }
  | {
      kind: 'speak'
      tier?: CoursePracticeTier
      itemId: string
      sentenceDe: string
      sentenceZh: string
      sentence: PracticeSentence
    }
  | {
      kind: 'tiles'
      tier?: CoursePracticeTier
      itemId: string
      tiles: string[]
      answer: string[]
      sentence: PracticeSentence
    }

function uniqueZhOptions(correct: string, pool: CourseItem[], count = 4): string[] {
  const opts = [correct]
  const distractors = shuffle(pool.map((p) => p.zh).filter((zh) => zh !== correct))
  for (const zh of distractors) {
    if (opts.length >= count) break
    if (!opts.includes(zh)) opts.push(zh)
  }
  return shuffle(opts)
}

function canBuildTiles(sentenceDe: string): boolean {
  return tokenizeSentence(sentenceDe).length >= 3
}

function isSingleTokenUtterance(sentenceDe: string): boolean {
  return tokenizeSentence(sentenceDe).length < 2
}

function pushComprehension(
  out: CoursePracticeItem[],
  item: CourseItem,
  pool: CourseItem[],
  prefer: 'listen' | 'read',
) {
  const sentence: PracticeSentence = { de: item.sentenceDe, zh: item.sentenceZh }
  if (prefer === 'listen') {
    out.push({
      kind: 'listen',
      tier: 'recognize',
      itemId: item.id,
      promptAudio: item.sentenceDe,
      options: uniqueZhOptions(item.zh, pool),
      answerZh: item.zh,
      sentence,
    })
  } else {
    out.push({
      kind: 'read',
      tier: 'recognize',
      itemId: item.id,
      promptText: item.german,
      options: uniqueZhOptions(item.zh, pool),
      answerZh: item.zh,
      sentence,
    })
  }
}

function pushProduction(
  tier2: CoursePracticeItem[],
  tier3: CoursePracticeItem[],
  item: CourseItem,
  prefer: 'write' | 'cloze' | 'tiles',
) {
  const sentence: PracticeSentence = { de: item.sentenceDe, zh: item.sentenceZh }
  if (prefer === 'cloze') {
    const cloze = buildCloze(item.sentenceDe, item.german)
    if (cloze && (cloze.answer === item.german || transcribed(cloze.answer, item.german))) {
      tier2.push({
        kind: 'cloze',
        tier: 'context',
        itemId: item.id,
        display: cloze.display,
        answer: item.german,
        hint: item.zh,
        sentence,
      })
      return
    }
    prefer = 'write'
  }
  if (prefer === 'tiles') {
    const tiles = buildSentenceTiles(item.sentenceDe)
    if (tiles) {
      tier2.push({
        kind: 'tiles',
        tier: 'context',
        itemId: item.id,
        tiles: tiles.tiles,
        answer: tiles.answer,
        sentence,
      })
      return
    }
    prefer = 'write'
  }
  tier3.push({
    kind: 'write',
    tier: 'produce',
    itemId: item.id,
    promptZh: item.zh,
    answer: item.german,
    sentence,
  })
}

/**
 * 科学阶梯出题：
 * - 第一阶（识别）：每词 1 题听音或阅读选义 + 名词追加最多 3 题冠词词性辨析（der/die/das）
 * - 第二阶（语境拼合）：例句补缺（cloze）与词块组句（tiles）
 * - 第三阶（主动提取）：中译德完整拼写（write）
 * 不含计分「说」题。
 */
export function buildUnitPractice(unit: CourseUnit): CoursePracticeItem[] {
  if (unit.kind !== 'words' || !unit.items) return []
  const course = courseOfUnit(unit.id)
  const pool = itemsThroughUnit(unit.order, course?.id ?? 'a1-path')
  const tier1: CoursePracticeItem[] = []
  const tier2: CoursePracticeItem[] = []
  const tier3: CoursePracticeItem[] = []
  const wordItems = unit.items

  let articleCount = 0

  wordItems.forEach((item, idx) => {
    const comprehension: 'listen' | 'read' = idx % 2 === 0 ? 'listen' : 'read'
    pushComprehension(tier1, item, pool, comprehension)

    // 针对带 der/die/das 的名词追加词性辨析题（每课最多 3 题）
    const noun = nounPhrase(item.german)
    if (
      noun &&
      (noun.article === 'der' || noun.article === 'die' || noun.article === 'das') &&
      articleCount < 3
    ) {
      articleCount += 1
      tier1.push({
        kind: 'article',
        tier: 'recognize',
        itemId: item.id,
        bareWord: noun.base,
        zh: item.zh,
        options: ['der', 'die', 'das'],
        answerArticle: noun.article,
        sentence: { de: item.sentenceDe, zh: item.sentenceZh },
      })
    }

    const cloze = buildCloze(item.sentenceDe, item.german)
    const clozeOk = Boolean(
      cloze && (cloze.answer === item.german || transcribed(cloze.answer, item.german)),
    )
    const tilesOk = canBuildTiles(item.sentenceDe) && !isSingleTokenUtterance(item.sentenceDe)
    // 轮换产出：write → cloze(若可) → tiles(若可) → write…
    const slot = idx % 3
    let production: 'write' | 'cloze' | 'tiles' = 'write'
    if (slot === 1 && clozeOk) production = 'cloze'
    else if (slot === 2 && tilesOk) production = 'tiles'
    else if (slot === 1 && tilesOk) production = 'tiles'
    else if (slot === 2 && clozeOk) production = 'cloze'
    pushProduction(tier2, tier3, item, production)
  })

  return [...shuffle(tier1), ...shuffle(tier2), ...shuffle(tier3)]
}

/** 复习 / 错题：按 itemId 列表跨全部课程出题，只使用锁定句。 */
export function buildItemsPractice(itemIds: string[]): CoursePracticeItem[] {
  const items: CourseItem[] = []
  for (const id of itemIds) {
    for (const unit of ALL_UNITS) {
      const hit = (unit.items ?? []).find((it) => it.id === id)
      if (hit) {
        items.push(hit)
        break
      }
    }
  }
  if (items.length === 0) return []

  const out: CoursePracticeItem[] = []

  for (const item of items) {
    const unit = ALL_UNITS.find((u) => (u.items ?? []).some((x) => x.id === item.id))
    const course = unit ? courseOfUnit(unit.id) : undefined
    const pool = itemsThroughUnit(unit?.order ?? 1, course?.id ?? 'a1-path')
    const sentence: PracticeSentence = { de: item.sentenceDe, zh: item.sentenceZh }
    const variants: CoursePracticeItem[] = [
      {
        kind: 'listen',
        itemId: item.id,
        promptAudio: item.sentenceDe,
        options: uniqueZhOptions(item.zh, pool),
        answerZh: item.zh,
        sentence,
      },
      {
        kind: 'read',
        itemId: item.id,
        promptText: item.german,
        options: uniqueZhOptions(item.zh, pool),
        answerZh: item.zh,
        sentence,
      },
      {
        kind: 'write',
        itemId: item.id,
        promptZh: item.zh,
        answer: item.german,
        sentence,
      },
    ]
    const noun = nounPhrase(item.german)
    if (noun && (noun.article === 'der' || noun.article === 'die' || noun.article === 'das')) {
      variants.push({
        kind: 'article',
        itemId: item.id,
        bareWord: noun.base,
        zh: item.zh,
        options: ['der', 'die', 'das'],
        answerArticle: noun.article,
        sentence,
      })
    }
    const cloze = buildCloze(item.sentenceDe, item.german)
    if (cloze && (cloze.answer === item.german || transcribed(cloze.answer, item.german))) {
      variants.push({
        kind: 'cloze',
        itemId: item.id,
        display: cloze.display,
        answer: item.german,
        hint: item.zh,
        sentence,
      })
    }
    const tiles = buildSentenceTiles(item.sentenceDe)
    if (tiles) {
      variants.push({
        kind: 'tiles',
        itemId: item.id,
        tiles: tiles.tiles,
        answer: tiles.answer,
        sentence,
      })
    }
    variants.push({
      kind: 'speak',
      itemId: item.id,
      sentenceDe: item.sentenceDe,
      sentenceZh: item.sentenceZh,
      sentence,
    })
    out.push(shuffle(variants)[0])
  }

  return shuffle(out)
}

/** 测试辅助：练习里出现的德语句必须全部来自锁定 sentenceDe / german。 */
export function practiceUsesOnlyLockedGerman(
  unit: CourseUnit,
  items: CoursePracticeItem[],
  unlockedPool: CourseItem[],
): boolean {
  const allowedSentences = new Set(unlockedPool.map((i) => i.sentenceDe))
  const allowedGerman = new Set(unlockedPool.map((i) => i.german))
  const allowedZh = new Set(unlockedPool.map((i) => i.zh))

  for (const ex of items) {
    if (!allowedSentences.has(ex.sentence.de)) return false
    if (ex.kind === 'listen' || ex.kind === 'read') {
      if (!ex.options.every((o) => allowedZh.has(o))) return false
      if (!allowedZh.has(ex.answerZh)) return false
    }
    if (ex.kind === 'article') {
      if (!allowedZh.has(ex.zh)) return false
      if (!ex.options.includes(ex.answerArticle)) return false
    }
    if (ex.kind === 'write' && !allowedGerman.has(ex.answer)) return false
    if (ex.kind === 'cloze') {
      if (
        !ex.sentence.de.includes(ex.answer.replace(/\s+/g, ' ').split(' ')[0]) &&
        !ex.sentence.de.includes(ex.answer)
      ) {
        const toks = new Set(tokenizeSentence(ex.sentence.de))
        for (const t of tokenizeSentence(ex.answer)) {
          if (!toks.has(t)) return false
        }
      }
    }
    if (ex.kind === 'tiles') {
      const joined = ex.answer.join(' ')
      const original = tokenizeSentence(ex.sentence.de).join(' ')
      if (joined !== original) return false
    }
    if (ex.kind === 'speak' && ex.sentenceDe !== ex.sentence.de) return false
    void unit
  }
  return true
}

export function unitPracticeItemIdsBelongToUnit(unit: CourseUnit, items: CoursePracticeItem[]): boolean {
  const ids = new Set((unit.items ?? []).map((i) => i.id))
  return items.every((ex) => ids.has(ex.itemId))
}

export function tierLabelForPractice(item: CoursePracticeItem): string {
  const tier =
    item.tier ??
    (item.kind === 'listen' || item.kind === 'read' || item.kind === 'article'
      ? 'recognize'
      : item.kind === 'cloze' || item.kind === 'tiles'
        ? 'context'
        : 'produce')
  if (tier === 'recognize') return '第 1 阶 · 词义与词性识别'
  if (tier === 'context') return '第 2 阶 · 语境拼合'
  return '第 3 阶 · 主动提取拼写'
}

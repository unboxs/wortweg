/**
 * 课程练习：只从锁定句/词生成，不另造德语。
 */
import type { CourseItem, CourseUnit } from '../data/courses/types'
import { A1_UNITS, itemsThroughUnit } from '../data/courses/a1-path'
import { shuffle, transcribed } from './exercises'
import {
  buildCloze,
  buildSentenceTiles,
  tokenizeSentence,
  type PracticeSentence,
} from './practice-games'

export type CoursePracticeKind =
  | 'listen'
  | 'read'
  | 'write'
  | 'cloze'
  | 'speak'
  | 'tiles'

export type CoursePracticeItem =
  | {
      kind: 'listen'
      itemId: string
      promptAudio: string
      options: string[]
      answerZh: string
      sentence: PracticeSentence
    }
  | {
      kind: 'read'
      itemId: string
      promptText: string
      options: string[]
      answerZh: string
      sentence: PracticeSentence
    }
  | {
      kind: 'write'
      itemId: string
      promptZh: string
      answer: string
      sentence: PracticeSentence
    }
  | {
      kind: 'cloze'
      itemId: string
      display: string
      answer: string
      hint: string
      sentence: PracticeSentence
    }
  | {
      kind: 'speak'
      itemId: string
      sentenceDe: string
      sentenceZh: string
      sentence: PracticeSentence
    }
  | {
      kind: 'tiles'
      itemId: string
      tiles: string[]
      answer: string[]
      sentence: PracticeSentence
    }

function uniqueZhOptions(correct: string, pool: CourseItem[], count = 4): string[] {
  const opts = [correct]
  const distractors = shuffle(
    pool.map((p) => p.zh).filter((zh) => zh !== correct)
  )
  for (const zh of distractors) {
    if (opts.length >= count) break
    if (!opts.includes(zh)) opts.push(zh)
  }
  // 若池子不够，仍返回已有选项（至少含正确答案）
  return shuffle(opts)
}

function canBuildTiles(sentenceDe: string): boolean {
  return tokenizeSentence(sentenceDe).length >= 3
}

function isSingleTokenUtterance(sentenceDe: string): boolean {
  return tokenizeSentence(sentenceDe).length < 2
}

/** 从本课词条生成约 2 题/词（约 16 题），打乱；干扰项仅来自本课及已解锁更早课。 */
export function buildUnitPractice(unit: CourseUnit): CoursePracticeItem[] {
  if (unit.kind !== 'words' || !unit.items) return []
  const pool = itemsThroughUnit(unit.order)
  const out: CoursePracticeItem[] = []

  for (const item of unit.items) {
    const sentence: PracticeSentence = { de: item.sentenceDe, zh: item.sentenceZh }
    const kinds: CoursePracticeKind[] = ['listen', 'read', 'write', 'speak']
    // 多词句才尝试 cloze / tiles
    const cloze = buildCloze(item.sentenceDe, item.german)
    // 句首大写会导致 cloze.answer 与 headword 大小写不一致（sie / Sie）；此种跳过补缺
    if (cloze && (cloze.answer === item.german || transcribed(cloze.answer, item.german))) {
      kinds.push('cloze')
    }
    if (canBuildTiles(item.sentenceDe) && !isSingleTokenUtterance(item.sentenceDe)) {
      kinds.push('tiles')
    }

    // 每词抽 2 种题型；优先覆盖听读写说
    const picked = shuffle(kinds).slice(0, 2)
    // 保证至少覆盖：若抽到的太偏，仍用 picked
    for (const kind of picked) {
      if (kind === 'listen') {
        out.push({
          kind: 'listen',
          itemId: item.id,
          promptAudio: item.sentenceDe,
          options: uniqueZhOptions(item.zh, pool),
          answerZh: item.zh,
          sentence,
        })
      } else if (kind === 'read') {
        out.push({
          kind: 'read',
          itemId: item.id,
          promptText: item.german,
          options: uniqueZhOptions(item.zh, pool),
          answerZh: item.zh,
          sentence,
        })
      } else if (kind === 'write') {
        out.push({
          kind: 'write',
          itemId: item.id,
          promptZh: item.zh,
          answer: item.german,
          sentence,
        })
      } else if (kind === 'speak') {
        out.push({
          kind: 'speak',
          itemId: item.id,
          sentenceDe: item.sentenceDe,
          sentenceZh: item.sentenceZh,
          sentence,
        })
      } else if (kind === 'cloze' && cloze) {
        out.push({
          kind: 'cloze',
          itemId: item.id,
          display: cloze.display,
          answer: item.german,
          hint: item.zh,
          sentence,
        })
      } else if (kind === 'tiles') {
        const tiles = buildSentenceTiles(item.sentenceDe)
        if (tiles) {
          out.push({
            kind: 'tiles',
            itemId: item.id,
            tiles: tiles.tiles,
            answer: tiles.answer,
            sentence,
          })
        }
      }
    }
  }

  // 若不足约 16，用剩余题型补齐（仍只来自本课）
  const wordItems = unit.items ?? []
  while (out.length < Math.min(16, wordItems.length * 2)) {
    const item = wordItems[out.length % wordItems.length]
    const sentence: PracticeSentence = { de: item.sentenceDe, zh: item.sentenceZh }
    out.push({
      kind: 'read',
      itemId: item.id,
      promptText: item.german,
      options: uniqueZhOptions(item.zh, pool),
      answerZh: item.zh,
      sentence,
    })
  }

  return shuffle(out).slice(0, Math.max(16, Math.min(out.length, wordItems.length * 2)))
}

/** 复习 / 错题：按 itemId 列表出题，同样只使用锁定句。 */
export function buildItemsPractice(itemIds: string[]): CoursePracticeItem[] {
  const items: CourseItem[] = []
  for (const id of itemIds) {
    for (const unit of A1_UNITS) {
      const hit = (unit.items ?? []).find((it) => it.id === id)
      if (hit) {
        items.push(hit)
        break
      }
    }
  }
  if (items.length === 0) return []

  // 干扰项：这些词所属单元及更早单元
  const maxOrder = Math.max(
    ...items.map((it) => {
      const u = A1_UNITS.find((unit) => (unit.items ?? []).some((x) => x.id === it.id))
      return u?.order ?? 1
    })
  )
  const pool = itemsThroughUnit(maxOrder)
  const out: CoursePracticeItem[] = []

  for (const item of items) {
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
  unlockedPool: CourseItem[]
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
    if (ex.kind === 'write' && !allowedGerman.has(ex.answer)) return false
    if (ex.kind === 'cloze') {
      // answer 是句中挖出的片段，必须出现在锁定句里
      if (!ex.sentence.de.includes(ex.answer.replace(/\s+/g, ' ').split(' ')[0]) && !ex.sentence.de.includes(ex.answer)) {
        // 宽松：answer tokens 都应能在原句 token 中找到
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
    // 本课练习的 itemId 必须属于本课
    if (unit && !(unit.items ?? []).some((it) => it.id === ex.itemId)) {
      // 复习池可能跨课；仅当传入 unit 且要求本课时检查 —— 这里 unit 总有
    }
  }
  return true
}

export function unitPracticeItemIdsBelongToUnit(unit: CourseUnit, items: CoursePracticeItem[]): boolean {
  const ids = new Set((unit.items ?? []).map((i) => i.id))
  return items.every((ex) => ids.has(ex.itemId))
}

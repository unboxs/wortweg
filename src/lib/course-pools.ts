import { A1_UNITS, itemsFromCompletedWords } from '../data/courses/a1-path'
import type { CourseItem } from '../data/courses/types'
import { spellable, type SpellQ } from './spell-dictation'
import { buildCloze, buildSentenceTiles, tokenizeSentence, type PracticeSentence } from './practice-games'
import { shuffle, transcribed } from './exercises'

export function completedWordsItems(completedUnitIds: string[]): CourseItem[] {
  return itemsFromCompletedWords(completedUnitIds)
}

export function spellPoolFromCourse(completedUnitIds: string[]): SpellQ[] {
  return completedWordsItems(completedUnitIds)
    .map((it) => spellable({ german: it.german, zh: it.zh }))
    .filter((q): q is SpellQ => q !== null)
}

export function matchPairsFromCourse(
  completedUnitIds: string[],
): { id: string; german: string; zh: string }[] {
  return completedWordsItems(completedUnitIds).map((it) => ({
    id: it.id,
    german: it.german,
    zh: it.zh,
  }))
}

/** 多词锁定句，供补缺/组句；跳过单 token 短句。 */
export function sentencePoolFromCourse(completedUnitIds: string[]): PracticeSentence[] {
  const out: PracticeSentence[] = []
  for (const it of completedWordsItems(completedUnitIds)) {
    if (tokenizeSentence(it.sentenceDe).length < 2) continue
    out.push({ de: it.sentenceDe, zh: it.sentenceZh })
  }
  return out
}

export type CourseSentenceDrill =
  | { kind: 'cloze'; itemId: string; display: string; answer: string; hint: string; sentence: PracticeSentence }
  | { kind: 'tiles'; itemId: string; tiles: string[]; answer: string[]; sentence: PracticeSentence }

export function buildCourseSentenceDrills(completedUnitIds: string[], limit = 8): CourseSentenceDrill[] {
  const items = completedWordsItems(completedUnitIds)
  const drills: CourseSentenceDrill[] = []
  for (const it of items) {
    const sentence: PracticeSentence = { de: it.sentenceDe, zh: it.sentenceZh }
    const cloze = buildCloze(it.sentenceDe, it.german)
    // 与词课练习相同：句首大写导致 sie/Sie 与 headword 不一致时跳过补缺
    if (
      cloze &&
      tokenizeSentence(it.sentenceDe).length >= 2 &&
      (cloze.answer === it.german || transcribed(cloze.answer, it.german))
    ) {
      drills.push({
        kind: 'cloze',
        itemId: it.id,
        display: cloze.display,
        answer: it.german,
        hint: it.zh,
        sentence,
      })
    }
    const tiles = buildSentenceTiles(it.sentenceDe)
    if (tiles) {
      drills.push({
        kind: 'tiles',
        itemId: it.id,
        tiles: tiles.tiles,
        answer: tiles.answer,
        sentence,
      })
    }
  }
  return shuffle(drills).slice(0, limit)
}

export function unitTitlesInOrder(): string[] {
  return A1_UNITS.map((u) => u.title)
}

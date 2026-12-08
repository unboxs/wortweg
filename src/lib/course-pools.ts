import { ALL_UNITS, itemsFromCompletedWords, unitsOfCourse } from '../data/courses/catalog'
import type { CourseId, CourseItem } from '../data/courses/types'
import { spellable, type SpellQ } from './spell-dictation'
import { buildCloze, buildSentenceTiles, tokenizeSentence, type PracticeSentence } from './practice-games'
import { shuffle, transcribed } from './exercises'

export function completedWordsItems(
  completedUnitIds: string[],
  courseId?: CourseId,
): CourseItem[] {
  return itemsFromCompletedWords(completedUnitIds, courseId)
}

/** 自由选课模式下若该课程尚无已完成词课，则取本课程全部词条作题池。 */
export function coursePoolWithFallback(
  completedUnitIds: string[],
  courseId?: CourseId,
): CourseItem[] {
  const done = completedWordsItems(completedUnitIds, courseId)
  if (done.length > 0) return done
  const units = courseId ? unitsOfCourse(courseId) : ALL_UNITS
  return units.filter((u) => u.kind === 'words').flatMap((u) => u.items ?? [])
}

export function spellPoolFromCourse(
  completedUnitIds: string[],
  courseId?: CourseId,
): SpellQ[] {
  return completedWordsItems(completedUnitIds, courseId)
    .map((it) => spellable({ german: it.german, zh: it.zh }))
    .filter((q): q is SpellQ => q !== null)
}

export function matchPairsFromCourse(
  completedUnitIds: string[],
  courseId?: CourseId,
): { id: string; german: string; zh: string }[] {
  return completedWordsItems(completedUnitIds, courseId).map((it) => ({
    id: it.id,
    german: it.german,
    zh: it.zh,
  }))
}

/** 多词锁定句，供补缺/组句；跳过单 token 短句。 */
export function sentencePoolFromCourse(
  completedUnitIds: string[],
  courseId?: CourseId,
): PracticeSentence[] {
  const out: PracticeSentence[] = []
  for (const it of completedWordsItems(completedUnitIds, courseId)) {
    if (tokenizeSentence(it.sentenceDe).length < 2) continue
    out.push({ de: it.sentenceDe, zh: it.sentenceZh })
  }
  return out
}

export type CourseSentenceDrill =
  | { kind: 'cloze'; itemId: string; display: string; answer: string; hint: string; sentence: PracticeSentence }
  | { kind: 'tiles'; itemId: string; tiles: string[]; answer: string[]; sentence: PracticeSentence }

export function buildCourseSentenceDrills(
  completedUnitIds: string[],
  limit = 8,
  courseId?: CourseId,
): CourseSentenceDrill[] {
  const items = completedWordsItems(completedUnitIds, courseId)
  const drills: CourseSentenceDrill[] = []
  for (const it of items) {
    const sentence: PracticeSentence = { de: it.sentenceDe, zh: it.sentenceZh }
    const cloze = buildCloze(it.sentenceDe, it.german)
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

export function unitTitlesInOrder(courseId: CourseId = 'a1-path'): string[] {
  return unitsOfCourse(courseId).map((u) => u.title)
}

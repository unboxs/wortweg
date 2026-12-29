import { ALL_UNITS, itemsFromCompletedWords, unitsOfCourse } from '../data/courses/catalog'
import type { CourseId, CourseItem } from '../data/courses/types'
import { itemsForCompletedPasswort } from '../data/courses/a1-path/passwort-l1-seed'
import { SPELL_STARTER } from '../data/courses/a1-path/spell-starter'
import { spellable, type SpellQ } from './spell-dictation'
import { buildCloze, buildSentenceTiles, tokenizeSentence, type PracticeSentence } from './practice-games'
import { shuffle, transcribed } from './exercises'
import { loadWordSkillStats } from './bank-answer-events'
import { graduatedHeads } from './word-mastery-score'
import { wordHeadKey } from './word-mastery'
import { loadBankPathReview } from './bank-path-review'

const PLACEHOLDER = '（笔记短语）'

function hasRealZh(it: CourseItem): boolean {
  if (!it.zh || it.zh === PLACEHOLDER) return false
  if (it.sentenceZh === PLACEHOLDER) return false
  return true
}

/**
 * 课程路径四个基本功节点（字母听写/连线/翻译/句子补齐）的题池来源。
 * 生成的走遍德国单元 items 为空，故对已完成的 pd-* 小节并入本地第 1 课种子词句，
 * 再叠加嵌入 items（生活主题词等）。过滤掉占位中文「（笔记短语）」。
 */
function courseDrillItems(completedUnitIds: string[], courseId?: CourseId): CourseItem[] {
  const embedded = itemsFromCompletedWords(completedUnitIds, courseId)
  const seed = itemsForCompletedPasswort(completedUnitIds)
  const merged = [...seed, ...embedded]
  // 掌握达标词退出课程基本功题池（起步词 SPELL_STARTER 在 spellPoolFromCourse 里同样过滤）。
  const graduated = graduatedHeads(loadWordSkillStats(), loadBankPathReview())
  const seen = new Set<string>()
  return merged.filter((it) => {
    if (!hasRealZh(it) || seen.has(it.id)) return false
    if (graduated.has(wordHeadKey(it.german))) return false
    seen.add(it.id)
    return true
  })
}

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
  // 字母听写已后移为选修：到访时一般已有已完成词课，仍并入起步词池兜底（已达标的起步词除外）。
  const graduated = graduatedHeads(loadWordSkillStats(), loadBankPathReview())
  const starter = SPELL_STARTER.filter((it) => !graduated.has(wordHeadKey(it.german)))
  return [...starter, ...courseDrillItems(completedUnitIds, courseId)]
    .map((it) => spellable({ german: it.german, zh: it.zh }))
    .filter((q): q is SpellQ => q !== null)
}

export function matchPairsFromCourse(
  completedUnitIds: string[],
  courseId?: CourseId,
): { id: string; german: string; zh: string }[] {
  return courseDrillItems(completedUnitIds, courseId).map((it) => ({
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
  for (const it of courseDrillItems(completedUnitIds, courseId)) {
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
  const drills: CourseSentenceDrill[] = []
  for (const it of courseDrillItems(completedUnitIds, courseId)) {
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


export type CourseTranslateDrill =
  | {
      kind: 'write'
      itemId: string
      promptZh: string
      answer: string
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

function uniqueZhOptions(correct: string, pool: CourseItem[], count = 4): string[] {
  const opts = [correct]
  const distractors = shuffle(pool.map((p) => p.zh).filter((zh) => zh !== correct))
  for (const zh of distractors) {
    if (opts.length >= count) break
    if (!opts.includes(zh)) opts.push(zh)
  }
  return shuffle(opts)
}

/** 中译德 write + 德译中 read，供课程路径「翻译」节点。 */
export function buildCourseTranslateDrills(
  completedUnitIds: string[],
  limit = 8,
  courseId?: CourseId,
): CourseTranslateDrill[] {
  const items = courseDrillItems(completedUnitIds, courseId)
  if (items.length === 0) return []
  const drills: CourseTranslateDrill[] = []
  const shuffled = shuffle([...items])
  for (let i = 0; i < shuffled.length && drills.length < limit; i++) {
    const it = shuffled[i]
    const sentence: PracticeSentence = { de: it.sentenceDe, zh: it.sentenceZh }
    if (i % 2 === 0) {
      drills.push({
        kind: 'write',
        itemId: it.id,
        promptZh: it.zh,
        answer: it.german,
        sentence,
      })
    } else {
      drills.push({
        kind: 'read',
        itemId: it.id,
        promptText: it.german,
        options: uniqueZhOptions(it.zh, items),
        answerZh: it.zh,
        sentence,
      })
    }
  }
  return drills
}

export function unitTitlesInOrder(courseId: CourseId = 'a1-path'): string[] {
  return unitsOfCourse(courseId).map((u) => u.title)
}

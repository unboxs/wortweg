import type {
  Course,
  CourseItem,
  CourseUnit,
  CourseUnitKind,
  ListenLine,
  ListenPiece,
  ListenQuestion,
} from '../types'
import courseMeta from './course.json'
import unit01 from './units/a1-01-greetings.json'
import unit02 from './units/a1-02-courtesy.json'
import unitSceneGreeting from './units/a1-scene-greeting.json'
import unit03 from './units/a1-03-pronouns.json'
import unit04 from './units/a1-04-questions.json'
import unitSceneDirections from './units/a1-scene-directions.json'
import unit05 from './units/a1-05-particles.json'
import unit06 from './units/a1-06-time.json'
import unitSkillSpell from './units/a1-skill-spell.json'
import unitSkillNumbers from './units/a1-skill-numbers.json'
import unitPracticeMatch from './units/a1-practice-match.json'
import unitPracticeSentences from './units/a1-practice-sentences.json'
import unitSceneCafe from './units/a1-scene-cafe.json'
import unitSceneBakery from './units/a1-scene-bakery.json'
import unitSceneBus from './units/a1-scene-bus.json'
import unit07 from './units/a1-07-family.json'
import unit08 from './units/a1-08-verbs.json'
import unitSceneSupermarket from './units/a1-scene-supermarket.json'
import unit09 from './units/a1-09-food.json'
import unit10 from './units/a1-10-modals.json'
import unit11 from './units/a1-11-home.json'
import unitSceneRestaurant from './units/a1-scene-restaurant.json'
import unit12 from './units/a1-12-weekdays.json'
import unitPracticeReview from './units/a1-practice-review.json'

const UNIT_FILES: CourseUnit[] = [
  unit01 as CourseUnit,
  unit02 as CourseUnit,
  unitSceneGreeting as CourseUnit,
  unit03 as CourseUnit,
  unit04 as CourseUnit,
  unitSceneDirections as CourseUnit,
  unit05 as CourseUnit,
  unit06 as CourseUnit,
  unitSkillSpell as CourseUnit,
  unitSkillNumbers as CourseUnit,
  unitPracticeMatch as CourseUnit,
  unitPracticeSentences as CourseUnit,
  unitSceneCafe as CourseUnit,
  unitSceneBakery as CourseUnit,
  unitSceneBus as CourseUnit,
  unit07 as CourseUnit,
  unit08 as CourseUnit,
  unitSceneSupermarket as CourseUnit,
  unit09 as CourseUnit,
  unit10 as CourseUnit,
  unit11 as CourseUnit,
  unitSceneRestaurant as CourseUnit,
  unit12 as CourseUnit,
  unitPracticeReview as CourseUnit,
]

const SCENE_IDS = new Set([
  'greeting',
  'directions',
  'cafe',
  'bakery',
  'bus',
  'supermarket',
  'restaurant',
])
const KINDS = new Set<CourseUnitKind>([
  'words',
  'scene',
  'skill-spell',
  'skill-numbers',
  'practice-match',
  'practice-sentences',
])

function assertItem(item: CourseItem, unitId: string) {
  if (!item.id || !item.german || !item.zh || !item.sentenceDe || !item.sentenceZh) {
    throw new Error(`课程词条不完整：${unitId}/${item.id ?? '?'}`)
  }
}

function assertUnit(unit: CourseUnit, expectedId: string, order: number) {
  if (unit.id !== expectedId) throw new Error(`单元 id 不匹配：期望 ${expectedId}，实际 ${unit.id}`)
  if (unit.order !== order) throw new Error(`单元顺序不匹配：${unit.id}`)
  if (!unit.title || !unit.hook || !unit.tip || !unit.recap) {
    throw new Error(`单元文案不完整：${unit.id}`)
  }
  if (!KINDS.has(unit.kind)) throw new Error(`未知 kind：${unit.id}/${unit.kind}`)
  if (unit.kind === 'words') {
    if (!Array.isArray(unit.items) || unit.items.length !== 8) {
      throw new Error(`词课词条数量必须为 8：${unit.id}`)
    }
    for (const item of unit.items) assertItem(item, unit.id)
  } else if (unit.kind === 'scene') {
    if (!unit.sceneId || !SCENE_IDS.has(unit.sceneId)) {
      throw new Error(`场景课 sceneId 无效：${unit.id}`)
    }
  }
}

export const A1_COURSE: Course = courseMeta as Course

if (A1_COURSE.id !== 'a1-path' || A1_COURSE.title !== 'A1 日常入门') {
  throw new Error('课程元数据被改动')
}
if (A1_COURSE.units.length !== 24) {
  throw new Error('A1 课程单元数量必须为 24')
}

const byId = new Map<string, CourseUnit>()
for (let i = 0; i < A1_COURSE.units.length; i++) {
  const id = A1_COURSE.units[i]
  const unit = UNIT_FILES.find((u) => u.id === id)
  if (!unit) throw new Error(`缺少单元文件：${id}`)
  assertUnit(unit, id, i + 1)
  byId.set(id, unit)
}

export const A1_UNITS: CourseUnit[] = A1_COURSE.units.map((id) => byId.get(id)!)

export function unitById(id: string | undefined): CourseUnit | undefined {
  if (!id) return undefined
  return byId.get(id)
}

export function itemById(unit: CourseUnit, itemId: string): CourseItem | undefined {
  return unit.items?.find((it) => it.id === itemId)
}

/** 到指定顺序为止的词课词条（含当前词课），供词课练习干扰项。 */
export function itemsThroughUnit(orderInclusive: number): CourseItem[] {
  return A1_UNITS.filter((u) => u.kind === 'words' && u.order <= orderInclusive).flatMap(
    (u) => u.items ?? [],
  )
}

/** 仅已完成词课里的词条（技能/练习池）。 */
export function itemsFromCompletedWords(completedUnitIds: string[]): CourseItem[] {
  const done = new Set(completedUnitIds)
  return A1_UNITS.filter((u) => u.kind === 'words' && done.has(u.id)).flatMap((u) => u.items ?? [])
}

export function allCourseItems(): CourseItem[] {
  return A1_UNITS.filter((u) => u.kind === 'words').flatMap((u) => u.items ?? [])
}

export function findItemRef(itemId: string): { unit: CourseUnit; item: CourseItem } | undefined {
  for (const unit of A1_UNITS) {
    if (unit.kind !== 'words' || !unit.items) continue
    const item = unit.items.find((it) => it.id === itemId)
    if (item) return { unit, item }
  }
  return undefined
}

export function wordsUnitsCompleted(completedUnitIds: string[]): boolean {
  return A1_UNITS.some((u) => u.kind === 'words' && completedUnitIds.includes(u.id))
}

export type ListenRef =
  | {
      kind: 'piece'
      unit: CourseUnit
      piece: ListenPiece
      question: ListenQuestion
      lines: ListenLine[]
    }
  | {
      kind: 'scene'
      unit: CourseUnit
      question: ListenQuestion
      sceneId: string
    }

/** 听力题 id → 单元 / 片段或场景对话 / 题目。 */
export function findListenRef(questionId: string): ListenRef | undefined {
  for (const unit of A1_UNITS) {
    if (unit.listen) {
      for (const piece of unit.listen) {
        const question = piece.questions.find((q) => q.id === questionId)
        if (question) {
          return { kind: 'piece', unit, piece, question, lines: piece.lines }
        }
      }
    }
    if (unit.listenQuestions && unit.sceneId) {
      const question = unit.listenQuestions.find((q) => q.id === questionId)
      if (question) {
        return { kind: 'scene', unit, question, sceneId: unit.sceneId }
      }
    }
  }
  return undefined
}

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
import unitPdA1L11 from './units/pd-a1-l1-1.json'
import unitPdA1L12 from './units/pd-a1-l1-2.json'
import unitPdA1L13 from './units/pd-a1-l1-3.json'
import unitPdA1L14 from './units/pd-a1-l1-4.json'
import unitPdA1L15 from './units/pd-a1-l1-5.json'
import unitPdA1L16 from './units/pd-a1-l1-6.json'
import unitPdA1L17 from './units/pd-a1-l1-7.json'
import unitPdA1L18 from './units/pd-a1-l1-8.json'
import unitPdA1L21 from './units/pd-a1-l2-1.json'
import unitPdA1L22 from './units/pd-a1-l2-2.json'
import unitPdA1L23 from './units/pd-a1-l2-3.json'
import unitPdA1L24 from './units/pd-a1-l2-4.json'
import unitPdA1L25 from './units/pd-a1-l2-5.json'
import unitPdA1L26 from './units/pd-a1-l2-6.json'
import unitPdA1L31 from './units/pd-a1-l3-1.json'
import unitPdA1L32 from './units/pd-a1-l3-2.json'
import unitPdA1L33 from './units/pd-a1-l3-3.json'
import unitPdA1L34 from './units/pd-a1-l3-4.json'
import unitPdA1L35 from './units/pd-a1-l3-5.json'
import unitPdA1L36 from './units/pd-a1-l3-6.json'
import unitPdA1L37 from './units/pd-a1-l3-7.json'
import unitPdA1L38 from './units/pd-a1-l3-8.json'
import unitA101 from './units/a1-01-greetings.json'
import unitA102 from './units/a1-02-courtesy.json'
import unitA103 from './units/a1-03-pronouns.json'
import unitA104 from './units/a1-04-questions.json'
import unitA105 from './units/a1-05-particles.json'
import unitA106 from './units/a1-06-time.json'
import unitA107 from './units/a1-07-family.json'
import unitA108 from './units/a1-08-verbs.json'
import unitA109 from './units/a1-09-food.json'
import unitA110 from './units/a1-10-modals.json'
import unitA111 from './units/a1-11-home.json'
import unitA112 from './units/a1-12-weekdays.json'
import unitSkillSpell from './units/a1-skill-spell.json'
import unitSkillNumbers from './units/a1-skill-numbers.json'
import unitPracticeMatch from './units/a1-practice-match.json'
import unitPracticeTranslate from './units/a1-practice-translate.json'
import unitPracticeSentences from './units/a1-practice-sentences.json'
import unitSceneGreeting from './units/a1-scene-greeting.json'
import unitSceneDirections from './units/a1-scene-directions.json'
import unitSceneCafe from './units/a1-scene-cafe.json'
import unitSceneBakery from './units/a1-scene-bakery.json'
import unitSceneBus from './units/a1-scene-bus.json'
import unitSceneSupermarket from './units/a1-scene-supermarket.json'
import unitSceneRestaurant from './units/a1-scene-restaurant.json'
import unitPracticeReview from './units/a1-practice-review.json'

const UNIT_FILES: CourseUnit[] = [
  unitPdA1L11 as CourseUnit,
  unitPdA1L12 as CourseUnit,
  unitPdA1L13 as CourseUnit,
  unitPdA1L14 as CourseUnit,
  unitPdA1L15 as CourseUnit,
  unitPdA1L16 as CourseUnit,
  unitPdA1L17 as CourseUnit,
  unitPdA1L18 as CourseUnit,
  unitPdA1L21 as CourseUnit,
  unitPdA1L22 as CourseUnit,
  unitPdA1L23 as CourseUnit,
  unitPdA1L24 as CourseUnit,
  unitPdA1L25 as CourseUnit,
  unitPdA1L26 as CourseUnit,
  unitPdA1L31 as CourseUnit,
  unitPdA1L32 as CourseUnit,
  unitPdA1L33 as CourseUnit,
  unitPdA1L34 as CourseUnit,
  unitPdA1L35 as CourseUnit,
  unitPdA1L36 as CourseUnit,
  unitPdA1L37 as CourseUnit,
  unitPdA1L38 as CourseUnit,
  unitA101 as CourseUnit,
  unitA102 as CourseUnit,
  unitA103 as CourseUnit,
  unitA104 as CourseUnit,
  unitA105 as CourseUnit,
  unitA106 as CourseUnit,
  unitA107 as CourseUnit,
  unitA108 as CourseUnit,
  unitA109 as CourseUnit,
  unitA110 as CourseUnit,
  unitA111 as CourseUnit,
  unitA112 as CourseUnit,
  unitSkillSpell as CourseUnit,
  unitSkillNumbers as CourseUnit,
  unitPracticeMatch as CourseUnit,
  unitPracticeTranslate as CourseUnit,
  unitPracticeSentences as CourseUnit,
  unitSceneGreeting as CourseUnit,
  unitSceneDirections as CourseUnit,
  unitSceneCafe as CourseUnit,
  unitSceneBakery as CourseUnit,
  unitSceneBus as CourseUnit,
  unitSceneSupermarket as CourseUnit,
  unitSceneRestaurant as CourseUnit,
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
  'practice-translate',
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
    const n = unit.items?.length ?? 0
    if (!Array.isArray(unit.items) || n < 6 || n > 20) {
      throw new Error(`词课词条数量须为 6–20：${unit.id}（${n}）`)
    }
    for (const item of unit.items) assertItem(item, unit.id)
  } else if (unit.kind === 'scene') {
    if (!unit.sceneId || !SCENE_IDS.has(unit.sceneId)) {
      throw new Error(`场景课 sceneId 无效：${unit.id}`)
    }
  }
}

export const A1_COURSE: Course = courseMeta as Course

if (A1_COURSE.id !== 'a1-path' || A1_COURSE.title !== 'A1 走遍德国') {
  throw new Error('课程元数据被改动')
}
if (A1_COURSE.units.length !== 47) {
  throw new Error('A1 课程单元数量必须为 47')
}
if (!A1_COURSE.units.includes('pd-a1-l1-3') || !A1_COURSE.units.includes('a1-01-greetings')) {
  throw new Error('A1 路径须含走遍德国 pd-a1-* 脊梁，并挂回生活主题词 a1-01-greetings…a1-12')
}
if (!A1_COURSE.units.includes('a1-practice-translate')) {
  throw new Error('A1 基本功须含翻译节点 a1-practice-translate')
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

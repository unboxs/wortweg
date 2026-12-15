import type {
  Course,
  CourseItem,
  CourseUnit,
  CourseUnitKind,
  ListenLine,
  ListenPiece,
  ListenQuestion,
} from '../types'
import courseMeta from './generated/course-meta.json'
import passwortUnits from './generated/passwort-units.json'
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

const EXTRA_UNIT_FILES: CourseUnit[] = [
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

const PASSWORT_UNITS = passwortUnits as CourseUnit[]
const UNIT_FILES: CourseUnit[] = [...PASSWORT_UNITS, ...EXTRA_UNIT_FILES]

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
  if (unit.order !== order) throw new Error(`单元顺序不匹配：${unit.id}（order ${unit.order} vs ${order}）`)
  if (!unit.title || !unit.hook || !unit.tip || !unit.recap) {
    throw new Error(`单元文案不完整：${unit.id}`)
  }
  if (!KINDS.has(unit.kind)) throw new Error(`未知 kind：${unit.id}/${unit.kind}`)
  if (unit.kind === 'words') {
    const remote = Boolean(unit.practiceRemote && unit.noteLessonId)
    const n = unit.items?.length ?? 0
    if (remote) {
      // 练习词条运行时加载；本地可为空
      if (unit.items) {
        for (const item of unit.items) assertItem(item, unit.id)
      }
    } else {
      if (!Array.isArray(unit.items) || n < 6 || n > 20) {
        throw new Error(`词课词条数量须为 6–20：${unit.id}（${n}）`)
      }
      for (const item of unit.items) assertItem(item, unit.id)
    }
  } else if (unit.kind === 'scene') {
    if (!unit.sceneId || !SCENE_IDS.has(unit.sceneId)) {
      throw new Error(`场景课 sceneId 无效：${unit.id}`)
    }
  }
}

export const A1_COURSE: Course = courseMeta as Course

if (A1_COURSE.id !== 'a1-path' || A1_COURSE.title !== '走遍德国') {
  throw new Error('课程元数据被改动')
}
if (A1_COURSE.units.length !== 209) {
  throw new Error(`走遍德国课程单元数量必须为 209，实际 ${A1_COURSE.units.length}`)
}
if (
  !A1_COURSE.units.includes('pd-a1-l1-3') ||
  !A1_COURSE.units.includes('pd-a2-l11-1') ||
  !A1_COURSE.units.includes('pd-b1-l21-1') ||
  !A1_COURSE.units.includes('a1-01-greetings')
) {
  throw new Error('课程须含走遍德国 pd-* 脊梁（含 A2/B1）并挂回生活主题词')
}
if (!A1_COURSE.units.includes('a1-practice-translate')) {
  throw new Error('基本功须含翻译节点 a1-practice-translate')
}

const byId = new Map<string, CourseUnit>()
for (let i = 0; i < A1_COURSE.units.length; i++) {
  const id = A1_COURSE.units[i]
  const unit = UNIT_FILES.find((u) => u.id === id)
  if (!unit) throw new Error(`缺少单元文件：${id}`)
  // All units (incl. pd-* spine) take their order from the path list, so
  // reordering course-meta.json (e.g. moving a unit to elective later) never
  // desyncs from the generated files' stale order fields.
  const normalized: CourseUnit = { ...unit, order: i + 1 }
  assertUnit(normalized, id, i + 1)
  byId.set(id, normalized)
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

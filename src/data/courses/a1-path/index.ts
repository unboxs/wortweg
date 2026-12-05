import type { Course, CourseItem, CourseUnit } from '../types'
import courseMeta from './course.json'
import unit01 from './units/a1-01-greetings.json'
import unit02 from './units/a1-02-courtesy.json'
import unit03 from './units/a1-03-pronouns.json'
import unit04 from './units/a1-04-questions.json'
import unit05 from './units/a1-05-particles.json'
import unit06 from './units/a1-06-time.json'

const UNIT_FILES: CourseUnit[] = [
  unit01 as CourseUnit,
  unit02 as CourseUnit,
  unit03 as CourseUnit,
  unit04 as CourseUnit,
  unit05 as CourseUnit,
  unit06 as CourseUnit,
]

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
  if (!Array.isArray(unit.items) || unit.items.length !== 8) {
    throw new Error(`单元词条数量必须为 8：${unit.id}`)
  }
  for (const item of unit.items) assertItem(item, unit.id)
}

export const A1_COURSE: Course = courseMeta as Course

if (A1_COURSE.id !== 'a1-path' || A1_COURSE.title !== 'A1 日常入门') {
  throw new Error('课程元数据被改动')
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
  return unit.items.find((it) => it.id === itemId)
}

/** 已解锁单元（含当前可学）里的全部词条，供干扰项池使用。 */
export function itemsThroughUnit(orderInclusive: number): CourseItem[] {
  return A1_UNITS.filter((u) => u.order <= orderInclusive).flatMap((u) => u.items)
}

export function allCourseItems(): CourseItem[] {
  return A1_UNITS.flatMap((u) => u.items)
}

export function findItemRef(itemId: string): { unit: CourseUnit; item: CourseItem } | undefined {
  for (const unit of A1_UNITS) {
    const item = unit.items.find((it) => it.id === itemId)
    if (item) return { unit, item }
  }
  return undefined
}

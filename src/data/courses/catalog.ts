import { A1_COURSE, A1_UNITS, type ListenRef } from './a1-path'
import { PG_COURSE, PG_UNITS } from './phonetics-grammar'
import { A2_COURSE, A2_UNITS } from './a2-daily'
import { B1_COURSE, B1_UNITS } from './b1-bridge'
import type { Course, CourseId, CourseItem, CourseUnit } from './types'

export type { ListenRef }

export const COURSES: Course[] = [A1_COURSE, PG_COURSE, A2_COURSE, B1_COURSE]

const COURSE_UNITS_MAP: Record<CourseId, CourseUnit[]> = {
  'a1-path': A1_UNITS,
  'phonetics-grammar': PG_UNITS,
  'a2-daily': A2_UNITS,
  'b1-bridge': B1_UNITS,
}

export const ALL_UNITS: CourseUnit[] = COURSES.flatMap((c) => COURSE_UNITS_MAP[c.id])

const unitToCourse = new Map<string, Course>()
const unitMap = new Map<string, CourseUnit>()

for (const course of COURSES) {
  const units = COURSE_UNITS_MAP[course.id]
  for (const unit of units) {
    if (unitMap.has(unit.id)) {
      throw new Error(`重复的课程单元 id：${unit.id}`)
    }
    unitMap.set(unit.id, unit)
    unitToCourse.set(unit.id, course)
  }
}

/** 为基础 6 课提供与 Cover 导学卡一致的目标和语法锚点（不改动原 JSON 锁定文案）。 */
const A1_PEDAGOGY_OVERLAY: Record<string, { goal: string; grammarFocus: string }> = {
  'a1-01-greetings': {
    goal: '学完本课，你能按早/中/晚/睡前不同时间段自然地用德语问候与告别。',
    grammarFocus: '见面问候用第四格（Guten Morgen/Tag/Abend，阳性），而“晚安”用阴性 Gute Nacht（不加 -n）。',
  },
  'a1-02-courtesy': {
    goal: '学完本课，你能用德语礼貌道谢、回应“不客气”、打扰/致歉并互问近况。',
    grammarFocus: 'Wie geht es dir?（你好吗？）与 Mir geht es gut.（我很好）是固定第三格结构；对朋友说 dir，对陌生人/尊称用 Ihnen。',
  },
  'a1-03-pronouns': {
    goal: '学完本课，你能准确使用德语全部人称代词，并彻底分清 du（你）、ihr（你们）和 Sie（您）。',
    grammarFocus: '三个 sie/Sie 写法决定含义：小写 sie（她/他们），大写 Sie（您，任何位置都大写，动词用原形 -en）。',
  },
  'a1-04-questions': {
    goal: '学完本课，你能用 W- 疑问词向别人提问姓名、事物、地点、来源、去向和原因。',
    grammarFocus: '德语特殊疑问句（W-Frage）语序：疑问词放第 1 位 + 变位动词紧跟第 2 位 + 主语第 3 位（如 Woher kommst du?）。',
  },
  'a1-05-particles': {
    goal: '学完本课，你能用 ja / nein / nicht 做出肯定与否定回答，并加上常用程度和地点词。',
    grammarFocus: '否定形容词或地点时，nicht 放在被否定成分之前（Das ist nicht gut. / Er ist nicht hier.）。',
  },
  'a1-06-time': {
    goal: '学完本课，你能谈论昨天、今天、明天与当下，并用频率副词说明事件发生频率。',
    grammarFocus: '时间副词（heute, morgen, gestern）放在句首强调时，变位动词仍须守住第 2 位（Heute bin ich hier.）。',
  },
}

export function unitGoalFor(unit: CourseUnit): string {
  return unit.goal ?? A1_PEDAGOGY_OVERLAY[unit.id]?.goal ?? unit.hook
}

export function unitGrammarFocusFor(unit: CourseUnit): string {
  return unit.grammarFocus ?? A1_PEDAGOGY_OVERLAY[unit.id]?.grammarFocus ?? unit.tip
}

export function courseById(id: string | undefined | null): Course {
  const hit = COURSES.find((c) => c.id === id)
  return hit ?? A1_COURSE
}

export function unitsOfCourse(courseId: CourseId): CourseUnit[] {
  return COURSE_UNITS_MAP[courseId] ?? A1_UNITS
}

export function courseOfUnit(unitId: string | undefined): Course | undefined {
  if (!unitId) return undefined
  return unitToCourse.get(unitId)
}

export function unitById(id: string | undefined): CourseUnit | undefined {
  if (!id) return undefined
  return unitMap.get(id)
}

export function itemById(unit: CourseUnit, itemId: string): CourseItem | undefined {
  return unit.items?.find((it) => it.id === itemId)
}

/** 某课程到指定顺序为止的词课词条（含当前词课），供干扰项。 */
export function itemsThroughUnit(orderInclusive: number, courseId: CourseId = 'a1-path'): CourseItem[] {
  return unitsOfCourse(courseId)
    .filter((u) => u.kind === 'words' && u.order <= orderInclusive)
    .flatMap((u) => u.items ?? [])
}

/** 已完成词课里的词条（可按课程筛选，若该课程尚无已完成词课则回落全局已完成词课）。 */
export function itemsFromCompletedWords(
  completedUnitIds: string[],
  courseId?: CourseId,
): CourseItem[] {
  const done = new Set(completedUnitIds)
  if (courseId) {
    const scoped = unitsOfCourse(courseId)
      .filter((u) => u.kind === 'words' && done.has(u.id))
      .flatMap((u) => u.items ?? [])
    if (scoped.length > 0) return scoped
  }
  return ALL_UNITS.filter((u) => u.kind === 'words' && done.has(u.id)).flatMap(
    (u) => u.items ?? [],
  )
}

export function allCourseItems(): CourseItem[] {
  return ALL_UNITS.filter((u) => u.kind === 'words').flatMap((u) => u.items ?? [])
}

export function findItemRef(itemId: string): { unit: CourseUnit; item: CourseItem; course: Course } | undefined {
  for (const unit of ALL_UNITS) {
    if (unit.kind !== 'words' || !unit.items) continue
    const item = unit.items.find((it) => it.id === itemId)
    if (item) {
      const course = courseOfUnit(unit.id) ?? A1_COURSE
      return { unit, item, course }
    }
  }
  return undefined
}

export function wordsUnitsCompleted(completedUnitIds: string[]): boolean {
  return ALL_UNITS.some((u) => u.kind === 'words' && completedUnitIds.includes(u.id))
}

export function findListenRef(questionId: string): ListenRef | undefined {
  for (const unit of ALL_UNITS) {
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

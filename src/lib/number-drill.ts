import { expandUmlauts } from './exercises'
import { numberToGerman } from './numbers'

/** 看数写词：大小写不敏感，ae/oe/ue/ss 仍宽松。 */
export function numberWordMatch(typed: string, german: string): boolean {
  const norm = (s: string) =>
    expandUmlauts(s)
      .toLowerCase()
      .replace(/[^0-9a-z ]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
  const answer = norm(typed)
  return answer !== '' && answer === norm(german)
}

export function numberWordMatchForValue(typed: string, value: number): boolean {
  return numberWordMatch(typed, numberToGerman(value))
}

/** 数字训练里空格在输入框聚焦时也重播。 */
export function numberSpaceReplaysWhileTyping(): boolean {
  return true
}

/**
 * 课程「数字训练」(a1-skill-numbers) 固定听力优先计划：
 * 听音辨数 5 → 数字串听力 2 → 看数写词 1，共 8 题。
 */
export type NumberCourseDrill = 'listen' | 'sequence' | 'spell'

export interface NumberCoursePhase {
  drill: NumberCourseDrill
  /** 本阶段中文短名，用于只读阶段指示 */
  label: string
  count: number
}

export interface NumberCoursePlan {
  phases: NumberCoursePhase[]
  total: number
}

export const NUMBER_COURSE_TASKS = 8

export function numberCoursePlan(): NumberCoursePlan {
  const phases: NumberCoursePhase[] = [
    { drill: 'listen', label: '听力', count: 5 },
    { drill: 'sequence', label: '数字串', count: 2 },
    { drill: 'spell', label: '写词', count: 1 },
  ]
  return { phases, total: phases.reduce((n, p) => n + p.count, 0) }
}

export interface NumberCoursePosition {
  /** 0-based 阶段下标 */
  phaseIndex: number
  drill: NumberCourseDrill
  label: string
  /** 阶段内第几题（1-based） */
  indexInPhase: number
  phaseCount: number
  /** 整课第几题（1-based，超过总数后停在最后一题） */
  taskNumber: number
  /** 只读指示文案，如「听力 3/5」 */
  text: string
}

/** presented = 当前屏幕上这题之前已完成的题数。 */
export function numberCoursePosition(presented: number): NumberCoursePosition {
  const plan = numberCoursePlan()
  const clamped = Math.max(0, Math.min(Math.floor(presented), plan.total - 1))
  let start = 0
  for (let i = 0; i < plan.phases.length; i++) {
    const p = plan.phases[i]
    if (clamped < start + p.count) {
      const indexInPhase = clamped - start + 1
      return {
        phaseIndex: i,
        drill: p.drill,
        label: p.label,
        indexInPhase,
        phaseCount: p.count,
        taskNumber: clamped + 1,
        text: `${p.label} ${indexInPhase}/${p.count}`,
      }
    }
    start += p.count
  }
  // unreachable: clamped < total
  const last = plan.phases[plan.phases.length - 1]
  return {
    phaseIndex: plan.phases.length - 1,
    drill: last.drill,
    label: last.label,
    indexInPhase: last.count,
    phaseCount: last.count,
    taskNumber: plan.total,
    text: `${last.label} ${last.count}/${last.count}`,
  }
}

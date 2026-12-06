import type { CourseUnit } from '../data/courses/types'

export type CoursePathNodeState = 'locked' | 'current' | 'completed'

export interface CoursePathNode {
  unit: CourseUnit
  state: CoursePathNodeState
  midProgress: boolean
  /** Trail zig-zag: even index leftish, odd rightish */
  side: 'left' | 'right'
}

/** Build map nodes from course units + progress facts. */
export function buildCoursePathNodes(input: {
  units: CourseUnit[]
  completedUnitIds: string[]
  currentUnitId: string | null
  isUnlocked: (unitId: string) => boolean
  midProgressUnitId?: string | null
}): CoursePathNode[] {
  return input.units.map((unit, i) => {
    const completed = input.completedUnitIds.includes(unit.id)
    const unlocked = input.isUnlocked(unit.id)
    let state: CoursePathNodeState
    if (completed) state = 'completed'
    else if (unlocked && input.currentUnitId === unit.id) state = 'current'
    else state = 'locked'

    return {
      unit,
      state,
      midProgress:
        !!input.midProgressUnitId &&
        input.midProgressUnitId === unit.id &&
        state === 'current',
      side: i % 2 === 0 ? 'left' : 'right',
    }
  })
}

export function kindChip(kind: CourseUnit['kind']): string {
  switch (kind) {
    case 'words':
      return '词句'
    case 'scene':
      return '场景'
    case 'skill-spell':
      return '听写'
    case 'skill-numbers':
      return '数字'
    case 'practice-match':
      return '连线'
    case 'practice-sentences':
      return '句子'
    default:
      return '课程'
  }
}

/** Teach shell must not expose hybrid advance CTA 「下一张」. */
export function teachAdvanceIsSwipeOnly(source: string): boolean {
  return !source.includes("'下一张'") && !source.includes('"下一张"') && !source.includes('慢速例句')
}

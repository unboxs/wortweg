import type { CourseUnit } from '../data/courses/types'

/** Percent of trail width; negative = left of center. Locked sequence (15 nodes). */
export const COURSE_PATH_OFFSETS = [
  -8, -32, 20, -22, 34, -4, 28, -30, 12, -26, 30, -14, 24, -28, 0,
] as const

export const COURSE_PATH_SECTIONS: ReadonlyArray<{
  id: string
  title: string
  unitIds: readonly string[]
}> = [
  {
    id: 'stop-1',
    title: '第 1 站 · 见面打招呼',
    unitIds: ['a1-01-greetings', 'a1-02-courtesy', 'a1-scene-greeting'],
  },
  {
    id: 'stop-2',
    title: '第 2 站 · 把话说清楚',
    unitIds: [
      'a1-03-pronouns',
      'a1-04-questions',
      'a1-scene-directions',
      'a1-05-particles',
      'a1-06-time',
    ],
  },
  {
    id: 'stop-3',
    title: '第 3 站 · 基本功',
    unitIds: [
      'a1-skill-spell',
      'a1-skill-numbers',
      'a1-practice-match',
      'a1-practice-sentences',
    ],
  },
  {
    id: 'stop-4',
    title: '第 4 站 · 出门办事',
    unitIds: ['a1-scene-cafe', 'a1-scene-bakery', 'a1-scene-bus'],
  },
]

export type CoursePathNodeState = 'locked' | 'current' | 'completed'

export interface CoursePathNode {
  unit: CourseUnit
  /** Always the unit title — locked nodes stay titled. */
  title: string
  state: CoursePathNodeState
  midProgress: boolean
  /** Locked horizontal offset (% of trail width from center). */
  offsetPercent: number
  orderIndex: number
}

export interface CoursePathSectionView {
  id: string
  title: string
  unitIds: readonly string[]
  nodes: CoursePathNode[]
  completedInSection: number
  totalInSection: number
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

    const offsetPercent = COURSE_PATH_OFFSETS[i] ?? 0

    return {
      unit,
      title: unit.title,
      state,
      midProgress:
        !!input.midProgressUnitId &&
        input.midProgressUnitId === unit.id &&
        state === 'current',
      offsetPercent,
      orderIndex: i,
    }
  })
}

export function buildCoursePathSections(nodes: CoursePathNode[]): CoursePathSectionView[] {
  const byId = new Map(nodes.map((n) => [n.unit.id, n]))
  return COURSE_PATH_SECTIONS.map((section) => {
    const sectionNodes = section.unitIds
      .map((id) => byId.get(id))
      .filter((n): n is CoursePathNode => !!n)
    const completedInSection = sectionNodes.filter((n) => n.state === 'completed').length
    return {
      id: section.id,
      title: section.title,
      unitIds: section.unitIds,
      nodes: sectionNodes,
      completedInSection,
      totalInSection: section.unitIds.length,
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

/** SVG path through node centers (x,y in the trail's local coords). */
export function snakePathThroughCenters(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return ''
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`
  let d = `M ${points[0].x} ${points[0].y}`
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1]
    const cur = points[i]
    const midY = (prev.y + cur.y) / 2
    d += ` C ${prev.x} ${midY}, ${cur.x} ${midY}, ${cur.x} ${cur.y}`
  }
  return d
}


/** Circle-center of a `.course-path-node` in the trail's local coordinates. */
export function nodeCenterInTrail(
  nodeEl: { getBoundingClientRect: () => DOMRect },
  trailEl: { getBoundingClientRect: () => DOMRect },
): { x: number; y: number } {
  const node = nodeEl.getBoundingClientRect()
  const trail = trailEl.getBoundingClientRect()
  return {
    x: node.left + node.width / 2 - trail.left,
    y: node.top + node.height / 2 - trail.top,
  }
}

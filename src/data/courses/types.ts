/** A1 课程路径：JSON 课程结构。字段名与课程 JSON 对齐。 */

export interface Course {
  id: 'a1-path'
  level: 'A1'
  title: 'A1 日常入门'
  description: string
  units: string[]
}

export interface CourseItem {
  id: string
  german: string
  zh: string
  sentenceDe: string
  sentenceZh: string
}

export type CourseUnitKind =
  | 'words'
  | 'scene'
  | 'skill-spell'
  | 'skill-numbers'
  | 'practice-match'
  | 'practice-sentences'

export interface CourseUnit {
  id: string
  order: number
  title: string
  hook: string
  tip: string
  recap: string
  kind: CourseUnitKind
  items?: CourseItem[]
  sceneId?: string
}

export type CourseStep = 'cover' | 'teach' | 'practice' | 'recap' | 'activity'

export type CourseBox = 1 | 2 | 3 | 4

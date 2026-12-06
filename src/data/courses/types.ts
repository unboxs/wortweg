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

export interface ListenExtraWord {
  de: string
  zh: string
}

export interface ListenLine {
  id: string
  /** omit or "旁白" for narrator */
  speaker?: string
  de: string
  zh: string
}

export interface ListenOption {
  id: string
  text: string
}

export interface ListenQuestion {
  id: string
  promptZh: string
  options: ListenOption[]
  answerId: string
}

export interface ListenPiece {
  id: string
  kind: 'story' | 'podcast'
  titleDe: string
  titleZh: string
  hookZh: string
  extraWords?: ListenExtraWord[]
  lines: ListenLine[]
  questions: ListenQuestion[]
}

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
  /** 词课：小故事 + 小播客 */
  listen?: ListenPiece[]
  /** 场景课：基于已有对话的听力题 */
  listenQuestions?: ListenQuestion[]
}

export type CourseStep = 'cover' | 'teach' | 'listen' | 'practice' | 'recap' | 'activity'

export type CourseBox = 1 | 2 | 3 | 4

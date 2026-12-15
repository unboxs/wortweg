/** 课程体系：JSON 课程结构与多课程目录类型。 */

export type CourseId = 'a1-path' | 'phonetics-grammar' | 'a2-daily' | 'b1-bridge'

export type CourseLevel = 'A1' | '基础专项' | 'A2' | 'B1'

export interface CourseSectionDef {
  id: string
  title: string
  subtitle?: string
  unitIds: string[]
}

export interface Course {
  id: CourseId
  level: CourseLevel
  title: string
  shortTitle?: string
  description: string
  units: string[]
  sections?: CourseSectionDef[]
}

export type CourseItemPos = 'noun' | 'verb' | 'adj' | 'adv' | 'pron' | 'phrase' | 'prep' | 'conj'

export interface CourseItem {
  id: string
  german: string
  zh: string
  sentenceDe: string
  sentenceZh: string
  /** 可选词性与语法元数据，用于词性色标与用法提示 */
  pos?: CourseItemPos
  gender?: 'der' | 'die' | 'das'
  plural?: string
  grammarNote?: string
}

export type CourseUnitKind =
  | 'words'
  | 'scene'
  | 'skill-spell'
  | 'skill-numbers'
  | 'practice-match'
  | 'practice-translate'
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
  /** 学习目标（封面导学卡片展示） */
  goal?: string
  /** 核心语法/规律锚点（封面及复盘高亮） */
  grammarFocus?: string
  /** 选修单元：不完成不阻挡后续单元解锁，当前课推荐跳过（字母听写等基本功） */
  elective?: boolean
  kind: CourseUnitKind
  items?: CourseItem[]
  sceneId?: string
  /** 词课：小故事 + 小播客 */
  listen?: ListenPiece[]
  /** 场景课：基于已有对话的听力题 */
  listenQuestions?: ListenQuestion[]
  /** GermanGarden lesson id，完整笔记在 /passwort-notes/lessons/<id>.json */
  noteLessonId?: string
  /** true：练习词条运行时从 /passwort-notes/practice/<noteLessonId>.json 拉取 */
  practiceRemote?: boolean
}

export type CourseStep = 'cover' | 'teach' | 'listen' | 'practice' | 'recap' | 'activity'

export type CourseBox = 1 | 2 | 3 | 4

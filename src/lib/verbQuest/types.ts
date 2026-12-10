// VerbQuest shared types. Align with demo data modules under src/data/verbQuest.

export type PronounId = 'ich' | 'du' | 'er' | 'ihr' | 'wir'

export interface Pronoun {
  id: PronounId
  label: string
  sub: string
  ending: string
}

export type RuleType =
  | 'regular'
  | 'regular-a'
  | 'add-e'
  | 'drop-s'
  | 'umlaut-a'
  | 'sein'

export interface Verb {
  infinitive: string
  stem: string
  meaning: string
  ruleType: RuleType
  tag?: string
  tagColor?: string
  tagText?: string
  forms?: Partial<Record<PronounId, string>>
  examples?: Partial<Record<PronounId, [string, string]>>
}

/** Demo conjugation quiz question shape */
export interface CoreQuestion {
  tag: string
  sentence: string
  hint: string
  options: string[]
  answer: string
  explain: string
}

export interface CoreLevel {
  id: number
  name: string
  tag: string
  color: string
  bg: string
  desc: string
  questions: CoreQuestion[]
}

/** Unified MC question used by quest engine (core + garden) */
export interface QuizQuestion {
  id: string
  tag: string
  /** Main line (German cloze or Chinese prompt) */
  prompt: string
  hint?: string
  options: string[]
  answer: string
  explain?: string
  lessonId?: string
}

export interface QuestLevel {
  id: number
  name: string
  tag: string
  color: string
  bg: string
  desc: string
  source: 'core' | 'garden'
  questions: QuizQuestion[]
}

export interface RoleplayOption {
  text: string
  correct: boolean
  explain: string
}

export interface RoleplayStep {
  npcDe: string
  npcCn: string
  prompt: string
  options: RoleplayOption[]
}

export interface Scenario {
  id: string
  title: string
  desc: string
  npcAvatar: string
  npcName: string
  steps: RoleplayStep[]
}

export interface Achievement {
  id: string
  icon: string
  name: string
  desc: string
}

export interface VerbQuestState {
  xp: number
  hearts: number
  unlockedLevels: number[]
  badges: string[]
  selectedVerbIdx: number
  selectedPronounId: PronounId
  soundOn: boolean
}

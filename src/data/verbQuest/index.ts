import { PRONOUNS as _PRONOUNS } from './pronouns'
import { VERBS as _VERBS } from './verbs'
import { LEVELS as _LEVELS } from './levels'
import { SCENARIOS as _SCENARIOS } from './scenarios'
import { ACHIEVEMENTS as _ACHIEVEMENTS } from './achievements'
import type {
  Pronoun,
  Verb,
  CoreLevel,
  Scenario,
  Achievement,
} from '../../lib/verbQuest/types'

export const PRONOUNS = _PRONOUNS as Pronoun[]
export const VERBS = _VERBS as Verb[]
export const LEVELS = _LEVELS as unknown as CoreLevel[]
export const SCENARIOS = _SCENARIOS as unknown as Record<string, Scenario>
export const ACHIEVEMENTS = _ACHIEVEMENTS as unknown as Achievement[]

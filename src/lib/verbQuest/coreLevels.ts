import { LEVELS } from '../../data/verbQuest/levels'
import type { CoreLevel, QuestLevel, QuizQuestion } from './types'

export function coreLevelsAsQuest(): QuestLevel[] {
  return (LEVELS as CoreLevel[]).map((lv) => ({
    id: lv.id,
    name: lv.name,
    tag: lv.tag,
    color: lv.color,
    bg: lv.bg,
    desc: lv.desc,
    source: 'core' as const,
    questions: lv.questions.map(
      (q, i): QuizQuestion => ({
        id: `core-${lv.id}-${i}`,
        tag: q.tag,
        prompt: q.sentence,
        hint: q.hint,
        options: q.options,
        answer: q.answer,
        explain: q.explain,
      }),
    ),
  }))
}

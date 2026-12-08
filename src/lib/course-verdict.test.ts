import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  advanceCourseVerdict,
  courseCorrectDelayMs,
  courseVerdictCta,
  courseVerdictFlashBug,
  markCourseCorrect,
  markCourseWrong,
} from './course-verdict'

const root = join(import.meta.dirname, '../..')

describe('courseVerdictCta', () => {
  it('correct never shows a CTA; wrong is always 继续', () => {
    expect(courseVerdictCta('idle')).toBeNull()
    expect(courseVerdictCta('correct')).toBeNull()
    expect(courseVerdictCta('wrong')).toBe('继续')
  })
})

describe('advanceCourseVerdict', () => {
  it('idles in the same update as the new index', () => {
    const judged = markCourseCorrect({ index: 0, status: 'idle' })
    expect(judged.status).toBe('correct')
    const next = advanceCourseVerdict(judged, 1)
    expect(next).toEqual({ index: 1, status: 'idle' })
    expect(courseVerdictFlashBug(next, 1)).toBe(false)
    expect(courseVerdictFlashBug({ index: 0, status: 'correct' }, 1)).toBe(true)
  })

  it('wrong continue also idles with the next index', () => {
    const wrong = markCourseWrong({ index: 2, status: 'idle' })
    expect(advanceCourseVerdict(wrong, 3)).toEqual({ index: 3, status: 'idle' })
  })
})

describe('courseCorrectDelayMs', () => {
  it('uses 800ms normally and 200ms for reduced motion', () => {
    expect(courseCorrectDelayMs(false)).toBe(800)
    expect(courseCorrectDelayMs(true)).toBe(200)
  })
})

describe('course verdict UI contracts', () => {
  const listen = readFileSync(join(root, 'src/components/CourseListen.tsx'), 'utf8')
  const player = readFileSync(join(root, 'src/pages/CoursePlayer.tsx'), 'utf8')
  const session = readFileSync(join(root, 'src/pages/CourseSession.tsx'), 'utf8')

  it('does not render 继续/下一则/下一题 after a correct verdict', () => {
    expect(listen).not.toMatch(/status === 'correct'[\s\S]{0,200}下一则/)
    expect(listen).not.toMatch(/status === 'correct'[\s\S]{0,200}继续/)
    expect(listen).toContain("courseVerdictCta(status) === '继续'")
    expect(listen).toMatch(/status === 'wrong' && \(/)
    expect(listen).not.toContain("index + 1 >= questions.length ? doneLabel : '继续'")
  })

  it('does not put course-answer-correct on a node that wraps the action button', () => {
    expect(listen).not.toMatch(/course-answer-correct[\s\S]{0,120}course-feedback-slot/)
    expect(listen).not.toMatch(/course-feedback-slot[\s\S]{0,80}course-answer-correct/)
    expect(player).not.toMatch(/course-feedback-slot \$\{status === 'correct' \? 'course-answer-correct'/)
    expect(player).not.toMatch(/course-feedback-slot[\s\S]{0,80}course-answer-correct/)
  })

  it('CourseSession correct has no 下一题 CTA', () => {
    expect(session).not.toMatch(/status === 'correct'[\s\S]{0,200}下一题/)
    expect(session).toContain("courseVerdictCta(status) === '继续'")
    expect(session).toMatch(/status === 'wrong' && \(/)
    // No scored-feedback button labeled 下一题
    expect(session).not.toMatch(/onClick=\{advanceIdle\}[\s\S]{0,40}下一题/)
    expect(session).not.toMatch(/onClick=\{advance\}[\s\S]{0,40}下一题/)
  })

  it('PracticePane shows 继续 only for wrong', () => {
    expect(player).toContain("courseVerdictCta(status) === '继续'")
    expect(player).toMatch(/status === 'wrong' && \(/)
  })
})

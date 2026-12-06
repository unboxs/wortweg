import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { A1_UNITS } from '../data/courses/a1-path'
import { courseTeachAutoplayText } from './course-listen-ui'
import { buildCoursePathNodes, kindChip, teachAdvanceIsSwipeOnly } from './course-path'

describe('course path nodes', () => {
  it('marks locked / current / completed and mid-progress', () => {
    const completed = ['a1-01-greetings']
    const current = 'a1-02-courtesy'
    const nodes = buildCoursePathNodes({
      units: A1_UNITS,
      completedUnitIds: completed,
      currentUnitId: current,
      isUnlocked: (id) => id === 'a1-01-greetings' || id === 'a1-02-courtesy',
      midProgressUnitId: 'a1-02-courtesy',
    })
    expect(nodes[0].state).toBe('completed')
    expect(nodes[1].state).toBe('current')
    expect(nodes[1].midProgress).toBe(true)
    expect(nodes[2].state).toBe('locked')
    expect(nodes[0].side).toBe('left')
    expect(nodes[1].side).toBe('right')
  })

  it('kindChip labels stay short', () => {
    expect(kindChip('words')).toBe('词句')
    expect(kindChip('scene')).toBe('场景')
    expect(kindChip('skill-spell')).toBe('听写')
  })
})

describe('course teach rewrite contracts', () => {
  const player = readFileSync(resolve(__dirname, '../pages/CoursePlayer.tsx'), 'utf8')

  it('does not keep hybrid 下一张 teach CTA', () => {
    expect(player.includes("'下一张'")).toBe(false)
    expect(player.includes('"下一张"')).toBe(false)
    expect(player.includes('慢速例句')).toBe(false)
    expect(teachAdvanceIsSwipeOnly(player)).toBe(true)
  })

  it('startLesson no longer plays sentenceDe on enter', () => {
    expect(player).not.toMatch(/playText\(first\.sentenceDe/)
  })

  it('teach autoplay text is the headword', () => {
    expect(courseTeachAutoplayText({ german: 'Hallo', sentenceDe: 'Hallo, Ben!' })).toBe('Hallo')
  })

  it('uses teach-shell for the teach step', () => {
    expect(player).toContain('teach-shell')
    expect(player).toContain('认识这些词')
    expect(player).toContain('左右滑动或')
  })
})

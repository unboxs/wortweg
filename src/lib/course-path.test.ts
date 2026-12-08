import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { A1_COURSE, A1_UNITS } from '../data/courses/a1-path'
import { courseTeachAutoplayText } from './course-listen-ui'
import {
  COURSE_PATH_OFFSETS,
  buildCoursePathNodes,
  buildCoursePathSections,
  kindChip,
  nodeCenterInTrail,
  snakePathThroughCenters,
  teachAdvanceIsSwipeOnly,
} from './course-path'

describe('course path offsets and sections', () => {
  it('locks the designed 24-length offset sequence', () => {
    expect([...COURSE_PATH_OFFSETS]).toEqual([
      -8, -32, 20, -22, 34, -4, 28, -30, 12, -26, 30, -14, 24, -28, 0,
      26, -24, 18, -32, 14, -18, 30, -22, 0,
    ])
    expect(COURSE_PATH_OFFSETS).toHaveLength(24)
  })

  it('groups six sections with exact titles and unit ranges', () => {
    const sections = A1_COURSE.sections!
    expect(sections).toHaveLength(7)
    expect(sections.map((s) => s.title)).toEqual([
      '第 1 站 · 走遍德国 Lektion 1',
      '第 2 站 · 走遍德国 Lektion 2',
      '第 3 站 · 走遍德国 Lektion 3',
      '第 4 站 · 生活主题词',
      '第 5 站 · 基本功',
      '第 6 站 · 生活场景',
      '第 7 站 · 巩固',
    ])
    expect([...sections[0].unitIds]).toEqual(['pd-a1-l1-1','pd-a1-l1-2','pd-a1-l1-3','pd-a1-l1-4','pd-a1-l1-5','pd-a1-l1-6','pd-a1-l1-7','pd-a1-l1-8'])
    expect([...sections[1].unitIds]).toEqual(['pd-a1-l2-1','pd-a1-l2-2','pd-a1-l2-3','pd-a1-l2-4','pd-a1-l2-5','pd-a1-l2-6'])
    expect([...sections[2].unitIds]).toEqual(['pd-a1-l3-1','pd-a1-l3-2','pd-a1-l3-3','pd-a1-l3-4','pd-a1-l3-5','pd-a1-l3-6','pd-a1-l3-7','pd-a1-l3-8'])
    expect([...sections[3].unitIds]).toEqual(['a1-01-greetings','a1-02-courtesy','a1-03-pronouns','a1-04-questions','a1-05-particles','a1-06-time','a1-07-family','a1-08-verbs','a1-09-food','a1-10-modals','a1-11-home','a1-12-weekdays'])
    expect([...sections[4].unitIds]).toEqual(['a1-skill-spell','a1-skill-numbers','a1-practice-match','a1-practice-translate','a1-practice-sentences'])
    expect([...sections[5].unitIds]).toEqual(['a1-scene-greeting','a1-scene-directions','a1-scene-cafe','a1-scene-bakery','a1-scene-bus','a1-scene-supermarket','a1-scene-restaurant'])
    expect([...sections[6].unitIds]).toEqual(['a1-practice-review'])
  })
})

describe('course path nodes', () => {
  it('marks locked / current / completed and mid-progress; every node has a title', () => {
    const completed = ['pd-a1-l1-1']
    const current = 'pd-a1-l1-2'
    const nodes = buildCoursePathNodes({
      units: A1_UNITS,
      completedUnitIds: completed,
      currentUnitId: current,
      isUnlocked: (id) => id === 'pd-a1-l1-1' || id === 'pd-a1-l1-2',
      midProgressUnitId: 'pd-a1-l1-2',
    })
    expect(nodes[0].state).toBe('completed')
    expect(nodes[1].state).toBe('current')
    expect(nodes[1].midProgress).toBe(true)
    expect(nodes[2].state).toBe('locked')
    expect(nodes.every((n) => n.title.length > 0)).toBe(true)
    expect(nodes[2].title).toBe(A1_UNITS[2].title)
    expect(nodes.map((n, i) => n.offsetPercent)).toEqual(nodes.map((_, i) => COURSE_PATH_OFFSETS[i % COURSE_PATH_OFFSETS.length]))
    expect(nodes).toHaveLength(47)

    const sections = buildCoursePathSections(nodes)
    expect(sections).toHaveLength(7)
    expect(sections[0].completedInSection).toBe(1)
    expect(sections[0].totalInSection).toBe(8)
  })

  it('kindChip labels stay short', () => {
    expect(kindChip('words')).toBe('词句')
    expect(kindChip('scene')).toBe('场景')
    expect(kindChip('skill-spell')).toBe('听写')
    expect(kindChip('practice-translate')).toBe('翻译')
  })

  it('builds a snake path through centers', () => {
    const d = snakePathThroughCenters([
      { x: 10, y: 10 },
      { x: 40, y: 50 },
      { x: 20, y: 90 },
    ])
    expect(d.startsWith('M 10 10')).toBe(true)
    expect(d).toContain('C ')
  })
})

describe('course teach rewrite contracts', () => {
  const player = readFileSync(resolve(__dirname, '../pages/CoursePlayer.tsx'), 'utf8')
  const study = readFileSync(resolve(__dirname, '../pages/Study.tsx'), 'utf8')
  const pathComp = readFileSync(resolve(__dirname, '../components/CoursePath.tsx'), 'utf8')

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
    expect(player).toContain('courseTeachSwipeHint')
  })

  it('study home is top-aligned and path shows section banners', () => {
    const home = study.slice(study.indexOf('if (!mode)'), study.indexOf('// ── 读完'))
    const helpers = readFileSync(resolve(__dirname, './course-path.ts'), 'utf8')
    expect(home).not.toContain('items-center justify-center')
    expect(home).toContain('flex-col')
    expect(home).not.toMatch(/className="[^"]*p-safe/)
    expect(home).toContain('study-home-topbar')
    expect(home.indexOf('study-home-topbar')).toBeLessThan(home.indexOf('max-w-lg'))
    expect(home).toContain('课程')
    expect(home).toContain('ANKI_STUDY_TITLE')
    expect(home).toContain("homeTab === 'course'")
    expect(A1_COURSE.sections?.map((s) => s.title) ?? []).toEqual(
      expect.arrayContaining(['第 1 站 · 走遍德国 Lektion 1', '第 4 站 · 生活主题词', '第 5 站 · 基本功', '第 7 站 · 巩固']),
    )
    expect(helpers).toContain('course.sections')
    expect(pathComp).toContain('section.title')
    expect(pathComp).toContain('nodeCenterInTrail')
    expect(pathComp).toContain('viewBox')
    expect(pathComp).toContain('ResizeObserver')
    expect(pathComp).not.toContain('A1_COURSE.description')
    expect(pathComp).not.toMatch(/className=\"course-path-kind\"/)
  })

  it('nodeCenterInTrail uses the circle box, not a wider station', () => {
    const trail = {
      getBoundingClientRect: () =>
        ({ left: 100, top: 200, width: 300, height: 800, right: 400, bottom: 1000 }) as DOMRect,
    }
    const circle = {
      getBoundingClientRect: () =>
        ({ left: 150, top: 260, width: 52, height: 52, right: 202, bottom: 312 }) as DOMRect,
    }
    const station = {
      getBoundingClientRect: () =>
        ({ left: 120, top: 250, width: 280, height: 72, right: 400, bottom: 322 }) as DOMRect,
    }
    const fromCircle = nodeCenterInTrail(circle, trail)
    const fromStation = nodeCenterInTrail(station, trail)
    expect(fromCircle).toEqual({ x: 76, y: 86 })
    expect(fromStation.x).not.toBe(fromCircle.x)
  })
})

describe('study home top bar colors', () => {
  it('uses opaque theme-color hexes for the top bar', () => {
    const css = readFileSync(resolve(__dirname, '../index.css'), 'utf8')
    expect(css).toContain('.study-home-topbar')
    expect(css).toMatch(/\.study-home-topbar\s*\{[\s\S]*?background:\s*#ffffff/)
    expect(css).toMatch(/html\.dark \.study-home-topbar\s*\{[\s\S]*?background:\s*#09090b/)
    expect(css).toContain('padding-top: env(safe-area-inset-top')
  })
})

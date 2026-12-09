import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { A1_UNITS, itemsFromCompletedWords } from '../data/courses/a1-path'
import { itemsForCompletedPasswort } from '../data/courses/a1-path/passwort-l1-seed'
import {
  buildCourseSentenceDrills,
  buildCourseTranslateDrills,
  matchPairsFromCourse,
  spellPoolFromCourse,
} from './course-pools'
import { emptyProgress, completeUnit, currentUnitId } from './course-progress'

const root = join(import.meta.dirname, '../..')

describe('course skill pools from completed words only', () => {
  it('keeps match/translate/sentence empty before any words unit; spell has starter', () => {
    expect(spellPoolFromCourse([]).length).toBeGreaterThan(0)
    expect(spellPoolFromCourse([]).every((q) => q.zh && q.zh !== '（笔记短语）')).toBe(true)
    expect(matchPairsFromCourse([])).toEqual([])
    expect(buildCourseSentenceDrills([])).toEqual([])
  })


  it('thematic + Passwort completions feed spell/match/translate pools', () => {
    const completed = ['pd-a1-l1-1', 'a1-01-greetings']
    const items = itemsFromCompletedWords(completed)
    const seed = itemsForCompletedPasswort(completed)
    expect(items.length).toBeGreaterThan(0)
    expect(seed.length).toBeGreaterThan(0)
    expect(spellPoolFromCourse(completed).length).toBeGreaterThan(0)
    expect(matchPairsFromCourse(completed).length).toBe(seed.length + items.length)
    const tr = buildCourseTranslateDrills(completed, 8)
    expect(tr.length).toBeGreaterThan(0)
    expect(tr.every((d) => d.kind === 'write' || d.kind === 'read')).toBe(true)
  })
  it('draws from L1 seed for completed Passwort units plus embedded thematic items', () => {
    const completed = ['pd-a1-l1-1', 'pd-a1-l1-2']
    const embedded = itemsFromCompletedWords(completed)
    // generated pd units have empty items; pool must still be non-empty via L1 seed
    expect(embedded.length).toBe(0)
    const seed = itemsForCompletedPasswort(completed)
    expect(seed.length).toBeGreaterThan(0)
    const pairs = matchPairsFromCourse(completed)
    expect(pairs.length).toBe(seed.length)
    expect(pairs.every((p) => seed.some((it) => it.german === p.german && it.zh === p.zh))).toBe(true)
    expect(pairs.every((p) => p.zh !== '（笔记短语）')).toBe(true)
    const drills = buildCourseSentenceDrills(completed, 8)
    expect(drills.length).toBeGreaterThan(0)
    for (const d of drills) {
      expect(seed.some((it) => it.sentenceDe === d.sentence.de)).toBe(true)
    }
  })
})

describe('study homepage no longer lists standalone tool cards', () => {
  it('Study.tsx home copy drops old entry titles as cards', () => {
    const src = readFileSync(join(root, 'src/pages/Study.tsx'), 'utf8')
    // standalone card titles removed from home JSX
    expect(src).not.toContain('温习已掌握的词')
    expect(src).not.toContain('生活场景')
    expect(src).toContain('CourseHomeCard')
    expect(src).toContain('ANKI_STUDY_TITLE')
    expect(readFileSync(join(root, 'src/lib/anki-study-entry.ts'), 'utf8')).toContain('Anki 卡牌')
    const path = readFileSync(join(root, 'src/components/CoursePath.tsx'), 'utf8')
    expect(path).toContain('已完成 {done} / {units.length} 课')
    expect(path).toContain('course-path')
    expect(path).not.toContain('<ul className="mt-3 space-y-1.5">')
    // old home buttons for tools should not remain as card titles
    expect(src.includes('<MapPin')).toBe(false)
    expect(src.includes("setMode('match')")).toBe(false)
    expect(src.includes('温习已掌握的词')).toBe(false)
  })
})

describe('migration current unit', () => {
  it('points at first incomplete after early Passwort completions', () => {
    let s = emptyProgress()
    for (const id of ['a1-skill-spell', 'pd-a1-l1-1', 'pd-a1-l1-2']) {
      s = completeUnit(s, id, 1)
    }
    expect(currentUnitId(s)).toBe('pd-a1-l1-3')
    s = completeUnit(s, 'pd-a1-l1-3', 1)
    expect(currentUnitId(s)).toBe('pd-a1-l1-4')
  })
})

describe('sentence drills skip sie/Sie case trap', () => {
  it('does not emit cloze whose display blank case disagrees with headword', () => {
    const completed = [
      'pd-a1-l1-1',
      'pd-a1-l1-2',
      'a1-03-pronouns',
      'a1-04-questions',
      'a1-05-particles',
      'a1-06-time',
    ]
    const drills = buildCourseSentenceDrills(completed, 50)
    const cloze = drills.filter((d) => d.kind === 'cloze')
    // 小写 sie 的句首是 Sie，补缺必须跳过；尊称 Sie 与句中一致，可以出
    expect(cloze.some((d) => d.itemId === 'sie')).toBe(false)
    for (const d of cloze) {
      if (d.itemId === 'Sie') expect(d.answer).toBe('Sie')
    }
    // pair ids present for match
    const pairs = matchPairsFromCourse(completed)
    expect(pairs.every((p) => typeof p.id === 'string' && p.id.length > 0)).toBe(true)
  })
})

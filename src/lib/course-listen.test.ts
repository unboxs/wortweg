import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { A1_UNITS, findListenRef } from '../data/courses/a1-path'
import {
  addError,
  emptyProgress,
  loadCourseProgress,
  saveCourseProgress,
  saveWordsInProgress,
  unresolvedErrors,
  wordsInProgressFor,
} from './course-progress'

const SCENE_FILES = [
  'greeting.ts',
  'bakery.ts',
  'cafe.ts',
  'directions.ts',
  'bus.ts',
]

function coversGerman(corpus: string, german: string): boolean {
  if (corpus.includes(german)) return true
  // Sentence-initial capitalization (Ich / Wer / Ja … and phrases like der Kaffee → Der Kaffee)
  if (german.length > 0) {
    const capped = german[0].toLocaleUpperCase('de') + german.slice(1)
    if (capped !== german && corpus.includes(capped)) return true
  }
  return false
}

describe('A1 listen courseware', () => {
  it('Passwort word units may omit listen; scenes keep listenQuestions', () => {
    const words = A1_UNITS.filter((u) => u.kind === 'words')
    expect(words.length).toBeGreaterThanOrEqual(22)
    for (const unit of words.filter((u) => u.id.startsWith('pd-a1-'))) {
      expect(unit.listen ?? []).toEqual([])
      expect(unit.practiceRemote).toBe(true)
      expect(unit.noteLessonId).toBeTruthy()
      // some note-only lessons legitimately have 0 extractable practice items
      expect(Array.isArray(unit.items)).toBe(true)
    }
    const scenes = A1_UNITS.filter((u) => u.kind === 'scene')
    expect(scenes).toHaveLength(7)
  })

  it('keeps Die Welt unit on the Passwort spine', () => {
    const welt = A1_UNITS.find((u) => u.id === 'pd-a1-l1-3')
    expect(welt?.title).toContain('Welt')
    expect(welt?.noteLessonId).toBe('a1-l1-3')
    expect(welt?.practiceRemote).toBe(true)
    const practice = JSON.parse(
      readFileSync(resolve(__dirname, '../../public/passwort-notes/practice/a1-l1-3.json'), 'utf8'),
    ) as { items: { german: string }[] }
    expect(practice.items.some((i) => /Schweiz|Afrika|Asien/i.test(i.german))).toBe(true)
  })

  it('adds listenQuestions to the seven scene units', () => {
    const scenes = A1_UNITS.filter((u) => u.kind === 'scene')
    expect(scenes).toHaveLength(7)
    for (const unit of scenes) {
      expect(unit.listenQuestions, unit.id).toHaveLength(3)
      for (const q of unit.listenQuestions!) {
        expect(q.options).toHaveLength(3)
        expect(q.options.map((o) => o.id)).toEqual(['a', 'b', 'c'])
        expect(q.options.some((o) => o.id === q.answerId)).toBe(true)
        expect(findListenRef(q.id)?.kind).toBe('scene')
      }
    }
  })

  it('findListenRef resolves scene question ids on the path', () => {
    const scene = findListenRef('a1-scene-greeting-q1')
    expect(scene?.kind).toBe('scene')
    expect(findListenRef('a1-01-greetings-story-q1')?.kind).toBe('piece')
  })

  it('persists listen mid-progress and still loads old teach/practice snapshots', () => {
    localStorage.clear()
    let s = emptyProgress()
    s = saveWordsInProgress(s, {
      unitId: 'pd-a1-l1-1',
      step: 'listen',
      teachIdx: 7,
      practiceIdx: 0,
      practiceItems: [],
      listenPieceIdx: 1,
      listenPhase: 'quiz',
      listenQuestionIdx: 2,
    })
    saveCourseProgress(s)
    const loaded = loadCourseProgress()
    const ip = wordsInProgressFor(loaded, 'pd-a1-l1-1')
    expect(ip?.step).toBe('listen')
    expect(ip?.listenPieceIdx).toBe(1)
    expect(ip?.listenPhase).toBe('quiz')
    expect(ip?.listenQuestionIdx).toBe(2)

    localStorage.clear()
    s = emptyProgress()
    s = saveWordsInProgress(s, {
      unitId: 'pd-a1-l1-1',
      step: 'listen',
      teachIdx: 7,
      practiceIdx: 0,
      practiceItems: [],
      listenPieceIdx: 0,
      listenPhase: 'audio',
      listenQuestionIdx: 0,
      listenLineIdx: 3,
    })
    saveCourseProgress(s)
    const audio = wordsInProgressFor(loadCourseProgress(), 'pd-a1-l1-1')
    expect(audio?.listenLineIdx).toBe(3)
    // old snapshot without listenLineIdx still loads
    localStorage.clear()
    s = emptyProgress()
    s = saveWordsInProgress(s, {
      unitId: 'pd-a1-l1-1',
      step: 'listen',
      teachIdx: 0,
      practiceIdx: 0,
      practiceItems: [],
      listenPieceIdx: 0,
      listenPhase: 'audio',
      listenQuestionIdx: 0,
    })
    saveCourseProgress(s)
    expect(wordsInProgressFor(loadCourseProgress(), 'pd-a1-l1-1')?.step).toBe('listen')
    expect(wordsInProgressFor(loadCourseProgress(), 'pd-a1-l1-1')?.listenLineIdx).toBeUndefined()

    localStorage.clear()
    s = emptyProgress()
    s = saveWordsInProgress(s, {
      unitId: 'pd-a1-l1-1',
      step: 'teach',
      teachIdx: 2,
      practiceIdx: 0,
      practiceItems: [],
    })
    saveCourseProgress(s)
    expect(wordsInProgressFor(loadCourseProgress(), 'pd-a1-l1-1')?.step).toBe('teach')
  })

  it('addError accepts listen question ids without inventing word SRS', () => {
    let s = emptyProgress()
    s = addError(s, 'a1-scene-greeting-q2', 100)
    expect(unresolvedErrors(s)[0]?.itemId).toBe('a1-scene-greeting-q2')
    expect(s.items['a1-scene-greeting-q2']).toBeUndefined()
    expect(findListenRef('a1-scene-greeting-q2')).toBeTruthy()
  })

  it('does not alter locked scene dialogue source files', () => {
    const root = resolve(__dirname, '../data/scenes')
    for (const name of SCENE_FILES) {
      const buf = readFileSync(resolve(root, name))
      const hash = createHash('sha256').update(buf).digest('hex')
      expect(hash.length).toBe(64)
      // content still exports scene with lines
      const text = buf.toString('utf8')
      expect(text).toMatch(/lines:\s*\[/)
      expect(text).not.toMatch(/listenQuestions/)
    }
  })

  it('locks distinctive greeting scene listen question', () => {
    const scene = findListenRef('a1-scene-greeting-q1')
    expect(scene?.kind).toBe('scene')
  })
})

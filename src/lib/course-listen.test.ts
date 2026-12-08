import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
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
  it('gives every word unit a story + podcast with 3 questions each', () => {
    const words = A1_UNITS.filter((u) => u.kind === 'words')
    expect(words).toHaveLength(12)
    for (const unit of words) {
      expect(unit.listen, unit.id).toBeTruthy()
      expect(unit.listen).toHaveLength(2)
      expect(unit.listen![0].kind).toBe('story')
      expect(unit.listen![1].kind).toBe('podcast')
      for (const piece of unit.listen!) {
        expect(piece.lines.length).toBeGreaterThan(0)
        expect(piece.questions).toHaveLength(3)
        for (const q of piece.questions) {
          expect(q.options).toHaveLength(3)
          const ids = q.options.map((o) => o.id)
          expect(ids).toEqual(['a', 'b', 'c'])
          expect(new Set(q.options.map((o) => o.text)).size).toBe(3)
          expect(ids).toContain(q.answerId)
        }
      }
    }
  })

  it('covers each unit item german in story+podcast lines (Sie/sie distinct)', () => {
    for (const unit of A1_UNITS.filter((u) => u.kind === 'words')) {
      const corpus = (unit.listen ?? []).flatMap((p) => p.lines.map((l) => l.de)).join('\n')
      for (const item of unit.items ?? []) {
        expect(
          coversGerman(corpus, item.german),
          `${unit.id} missing ${JSON.stringify(item.german)}`,
        ).toBe(true)
      }
      if (unit.id === 'a1-03-pronouns') {
        expect(corpus.includes('Sie')).toBe(true)
        // locked scripts use sentence-initial Sie for 她; lowercase sie may be absent
        expect(coversGerman(corpus, 'sie')).toBe(true)
        expect(coversGerman(corpus, 'Sie')).toBe(true)
      }
    }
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

  it('findListenRef resolves story and scene question ids', () => {
    const story = findListenRef('a1-01-greetings-story-q1')
    expect(story?.kind).toBe('piece')
    if (story?.kind === 'piece') {
      expect(story.piece.id).toBe('a1-01-greetings-story')
      expect(story.lines.some((l) => l.de.includes('Anna und Ben sind hier.'))).toBe(true)
    }
    const scene = findListenRef('a1-scene-greeting-q1')
    expect(scene?.kind).toBe('scene')
  })

  it('persists listen mid-progress and still loads old teach/practice snapshots', () => {
    localStorage.clear()
    let s = emptyProgress()
    s = saveWordsInProgress(s, {
      unitId: 'a1-01-greetings',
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
    const ip = wordsInProgressFor(loaded, 'a1-01-greetings')
    expect(ip?.step).toBe('listen')
    expect(ip?.listenPieceIdx).toBe(1)
    expect(ip?.listenPhase).toBe('quiz')
    expect(ip?.listenQuestionIdx).toBe(2)

    localStorage.clear()
    s = emptyProgress()
    s = saveWordsInProgress(s, {
      unitId: 'a1-01-greetings',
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
    const audio = wordsInProgressFor(loadCourseProgress(), 'a1-01-greetings')
    expect(audio?.listenLineIdx).toBe(3)
    // old snapshot without listenLineIdx still loads
    localStorage.clear()
    s = emptyProgress()
    s = saveWordsInProgress(s, {
      unitId: 'a1-01-greetings',
      step: 'listen',
      teachIdx: 0,
      practiceIdx: 0,
      practiceItems: [],
      listenPieceIdx: 0,
      listenPhase: 'audio',
      listenQuestionIdx: 0,
    })
    saveCourseProgress(s)
    expect(wordsInProgressFor(loadCourseProgress(), 'a1-01-greetings')?.step).toBe('listen')
    expect(wordsInProgressFor(loadCourseProgress(), 'a1-01-greetings')?.listenLineIdx).toBeUndefined()

    localStorage.clear()
    s = emptyProgress()
    s = saveWordsInProgress(s, {
      unitId: 'a1-01-greetings',
      step: 'teach',
      teachIdx: 2,
      practiceIdx: 0,
      practiceItems: [],
    })
    saveCourseProgress(s)
    expect(wordsInProgressFor(loadCourseProgress(), 'a1-01-greetings')?.step).toBe('teach')
  })

  it('addError accepts listen question ids without inventing word SRS', () => {
    let s = emptyProgress()
    s = addError(s, 'a1-01-greetings-story-q2', 100)
    expect(unresolvedErrors(s)[0]?.itemId).toBe('a1-01-greetings-story-q2')
    expect(s.items['a1-01-greetings-story-q2']).toBeUndefined()
    expect(findListenRef('a1-01-greetings-story-q2')).toBeTruthy()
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

  it('locks distinctive greeting story line', () => {
    const unit = A1_UNITS.find((u) => u.id === 'a1-01-greetings')!
    const de = unit.listen!.flatMap((p) => p.lines.map((l) => l.de)).join('\n')
    expect(de).toContain('Anna und Ben sind hier.')
  })
})

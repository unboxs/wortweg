import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(import.meta.dirname, '../..')
const study = readFileSync(join(root, 'src/pages/Study.tsx'), 'utf8')
const course = readFileSync(join(root, 'src/pages/CoursePlayer.tsx'), 'utf8')

describe('anki lesson shell wiring', () => {
  it('imports AnkiLessonCard in Study', () => {
    expect(study).toContain("import AnkiLessonCard from '../components/AnkiLessonCard'")
  })

  it('renders the duo-lesson-shell for imported decks', () => {
    expect(study).toContain('duo-lesson-shell')
    expect(study).toContain('<AnkiLessonCard')
  })

  it('keeps TeachCardSwiper for the built-in teach path', () => {
    expect(study).toContain('TeachCardSwiper')
  })

  it('CoursePlayer still uses TeachCardSwiper', () => {
    expect(course).toContain('TeachCardSwiper')
  })

  it('gates the Anki shell behind importedDeck before the poker return', () => {
    const ankiBranch = study.indexOf('if (importedDeck)')
    const ankiCard = study.indexOf('<AnkiLessonCard')
    const swiper = study.indexOf('<TeachCardSwiper')
    const teachShell = study.lastIndexOf('teach-shell')

    expect(ankiBranch).toBeGreaterThan(-1)
    expect(ankiCard).toBeGreaterThan(ankiBranch)
    // The imported branch must come before the final teach-shell return that
    // still hosts TeachCardSwiper.
    expect(teachShell).toBeGreaterThan(ankiCard)
    expect(swiper).toBeGreaterThan(ankiCard)
  })

  it('autoplays on goToTeachCard for imported decks', () => {
    expect(study).toMatch(/if \(importedDeck && next >= 0 && next < pool\.length\) \{\s*\n\s*startTeachAutoplay\(next\)\s*\n\s*queuePrefetch\(next\)/)
  })
})

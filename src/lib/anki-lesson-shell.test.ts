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

  it('locks the Anki shell to one screen with card-internal scrolling', () => {
    expect(study).toContain('anki-lesson-shell duo-lesson-shell')
    expect(study).toContain('anki-lesson-main duo-lesson-main')
    expect(study).toContain('className="anki-lesson-card"')
  })

  it('renders one row of five icon-only buttons in the Anki footer', () => {
    const start = study.indexOf('// Anki 导入牌组教学')
    const ankiBranch = study.slice(start, study.indexOf('teach-shell', start))
    expect(ankiBranch).toContain('anki-icon-footer duo-lesson-footer')

    // The footer itself must be a single horizontal row. The main area above
    // it may legitimately keep flex-col for vertical card stacking.
    const footerLine = ankiBranch.split('\n').find((line) => line.includes('anki-icon-footer')) ?? ''
    expect(footerLine).not.toContain('flex-col')

    // Order: prev, normal, slow, shadow read, next.
    const prev = ankiBranch.indexOf('aria-label="上一张"')
    const normal = ankiBranch.indexOf('void speakEntry(card)')
    const slow = ankiBranch.indexOf('settings.slowRate')
    const shadow = ankiBranch.indexOf('<ShadowRead')
    const next = ankiBranch.indexOf('aria-label="下一张"')
    expect(prev).toBeGreaterThan(-1)
    expect(normal).toBeGreaterThan(prev)
    expect(slow).toBeGreaterThan(normal)
    expect(shadow).toBeGreaterThan(slow)
    expect(next).toBeGreaterThan(shadow)

    // No visible button text in the Anki footer. Accessibility names such as
    // aria-label/title (e.g. 常速朗读/慢速朗读) and ShadowRead's CSS-hidden
    // label="跟读" may live in attributes, so strip attributes and JS string
    // literals first and only then assert that no JSX child text remains.
    const footer = ankiBranch.slice(ankiBranch.indexOf('anki-icon-footer'))
    const visibleText = footer
      .replace(/(?:aria-label|title|label)=\{?"[^"]*"\}?/g, '')
      .replace(/'[^']*'/g, '')
      .replace(/"[^"]*"/g, '')
    for (const word of ['上一张', '下一张', '常速', '慢速', '跟读']) {
      expect(visibleText).not.toContain(word)
    }

    expect(ankiBranch).not.toContain('shortcut-hint')
  })
})

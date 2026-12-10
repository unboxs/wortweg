import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(import.meta.dirname, '../..')
const src = readFileSync(join(root, 'src/components/AnkiLessonCard.tsx'), 'utf8')
const cssPath = join(root, 'src/components/AnkiLessonCard.css')
const css = readFileSync(cssPath, 'utf8')

describe('AnkiLessonCard source', () => {
  it('uses DeckImage for Anki media images', () => {
    expect(src).toContain('DeckImage')
  })

  it('never crops the image (object-contain in tsx, object-fit: contain in css)', () => {
    expect(src).toContain('object-contain')
    expect(src).not.toContain('object-cover')
    expect(src).toContain('AnkiLessonCard.css')
    expect(css).toContain('object-fit: contain')
  })

  it('caps image height so media does not overflow the card', () => {
    expect(css).toMatch(/42vh|22rem/)
  })

  it('does not use the teach-swiper / poker UI', () => {
    expect(src).not.toContain('TeachCardSwiper')
    expect(src).not.toContain('teach-poker')
    expect(src).not.toContain('teach-swiper')
  })

  it('renders the shared imported-bits face pieces', () => {
    expect(src).toContain('ExampleList')
    expect(src).toContain('IpaLine')
    expect(src).toContain('Gloss')
    expect(src).toContain('GrammarLine')
    expect(src).toContain('TtsNotice')
  })

  it('keeps the 例句原声/跟读 path via allowShadow', () => {
    expect(src).toContain('allowShadow')
  })

  it('does not own the parent footer controls (常速/慢速/跟读单词, prev/next, progress)', () => {
    expect(src).not.toContain('常速')
    expect(src).not.toContain('慢速')
    expect(src).not.toContain('跟读单词')
    expect(src).not.toContain('上一张')
    expect(src).not.toContain('下一张')
  })
})

describe('Anki lesson shell scoped styles (COM-39)', () => {
  it('locks the shell to one screen with no page scroll', () => {
    expect(css).toContain('.anki-lesson-shell.duo-lesson-shell')
    expect(css).toMatch(/height:\s*100dvh/)
    expect(css).toMatch(/max-height:\s*100dvh/)
    expect(css).toMatch(/overflow:\s*hidden/)
  })

  it('drops the extra bottom p-safe padding so the footer sits on the safe area', () => {
    expect(css).toContain('.anki-lesson-shell.p-safe')
    expect(css).toMatch(/padding-bottom:\s*0/)
  })

  it('gives the main area a definite height and hides its own overflow', () => {
    expect(css).toContain('.anki-lesson-main.duo-lesson-main')
    expect(css).toMatch(/min-height:\s*0/)
    expect(css).toMatch(/overflow:\s*hidden/)
  })

  it('makes the card fill the middle area and scroll internally', () => {
    expect(css).toContain('.anki-lesson-card')
    expect(css).toMatch(/height:\s*100%/)
    expect(css).toMatch(/overflow-y:\s*auto/)
  })

  it('lays the footer out as a single non-wrapping row of equal icon buttons', () => {
    expect(css).toContain('.anki-icon-footer.duo-lesson-footer')
    expect(css).toMatch(/flex-wrap:\s*nowrap/)
    expect(css).toMatch(/flex:\s*1 1 0/)
    expect(css).toMatch(/min-height:\s*48px/)
  })

  it('hides the ShadowRead capsule text span inside the icon footer only', () => {
    expect(css).toContain('.anki-icon-footer .teach-capsule > span')
    expect(css).toMatch(/display:\s*none/)
  })

  it('keeps the image uncropped', () => {
    expect(css).toContain('object-fit: contain')
  })
})

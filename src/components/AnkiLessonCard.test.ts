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

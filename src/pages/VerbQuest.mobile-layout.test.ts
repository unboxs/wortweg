import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const css = readFileSync(resolve(__dirname, '../styles/duo-verbquest.css'), 'utf8')
const lab = readFileSync(resolve(__dirname, '../components/verbQuest/VerbLab.tsx'), 'utf8')
const adventure = readFileSync(resolve(__dirname, '../components/verbQuest/VerbAdventure.tsx'), 'utf8')

describe('VerbQuest mobile layout COM-24', () => {
  it('defines lab grid/chip rules used by VerbLab', () => {
    expect(css).toMatch(/\.vq-lab__verb-grid\s*\{/)
    expect(css).toMatch(/grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/)
    expect(css).toMatch(/\.vq-lab__pronoun-row\s*\{/)
    expect(css).toMatch(/\.vq-lab__stem-ending\s*\{/)
    expect(css).toMatch(/\.vq-chip\s*\{/)
  })

  it('stretches adventure map full width', () => {
    expect(css).toMatch(/\.vq-map\s*\{[^}]*align-items:\s*stretch/s)
    expect(css).toMatch(/\.vq-map__levels\s*\{[^}]*width:\s*100%/s)
    expect(css).toMatch(/\.vq-map__sticky-cta\s*\{/)
  })

  it('VerbLab uses chips not vq-card buttons', () => {
    expect(lab).toContain('vq-lab__verb-grid')
    expect(lab).toContain('vq-chip')
    expect(lab).not.toMatch(/className=\{`vq-card btn btn-3d/)
  })

  it('VerbAdventure exposes sticky continue CTA', () => {
    expect(adventure).toContain('vq-map__sticky-cta')
    expect(adventure).toContain('vq-progress')
  })
})

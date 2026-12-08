import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { A1_COURSE, A1_UNITS } from '../data/courses/a1-path'
import { shouldOfferVerbQuest } from '../data/courses/a1-path/buildPasswortUnit'

const root = join(import.meta.dirname, '../..')

describe('COM-23 Duo + Passwort spine', () => {
  it('a1-path spine is Passwort Lektion 1–3', () => {
    expect(A1_COURSE.title).toBe('A1 走遍德国')
    expect(A1_COURSE.units).toContain('pd-a1-l1-3')
    expect(A1_COURSE.units).toContain('a1-01-greetings')
    expect(A1_COURSE.units).toContain('a1-practice-translate')
    expect(A1_UNITS.find((u) => u.id === 'pd-a1-l1-3')?.title).toMatch(/Welt/)
  })

  it('site CSS uses Duo green and mobile lesson shell', () => {
    const index = readFileSync(join(root, 'src/index.css'), 'utf8')
    const duoSite = readFileSync(join(root, 'src/styles/duo-site.css'), 'utf8')
    const vq = readFileSync(join(root, 'src/styles/duo-verbquest.css'), 'utf8')
    expect(index).toContain('duo-site.css')
    expect(index).toContain('#58cc02')
    expect(duoSite).toContain('duo-lesson-shell')
    expect(duoSite).toContain('28rem')
    expect(vq).toContain('28rem')
    expect(vq).toMatch(/overflow-x:\s*(auto|hidden)/)
  })

  it('quest bridge offered after verb-related Passwort units', () => {
    const u = A1_UNITS.find((x) => x.id === 'pd-a1-l1-6')!
    expect(shouldOfferVerbQuest(u)).toBe(true)
  })
})

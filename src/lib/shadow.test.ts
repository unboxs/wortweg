import { describe, expect, it } from 'vitest'
import { transcribed } from './exercises'
import { normalizeShadowText, shadowMatch } from './shadow'

describe('跟读比对不分大小写', () => {
  it('Zug、zug、ZUG 都算接近，别的词仍然不算', () => {
    expect(shadowMatch('Zug', 'zug')).toBe(true)
    expect(shadowMatch('Zug', 'ZUG')).toBe(true)
    expect(shadowMatch('Zug', 'Zug')).toBe(true)
    expect(shadowMatch('der Zug', 'zug')).toBe(true)
    expect(shadowMatch('Zug', 'Bahn')).toBe(false)
    expect(shadowMatch('der Punkt', 'Punkt')).toBe(true)
    expect(shadowMatch('der Punkt', 'Banane')).toBe(false)
  })

  it('der Abend 和系统听成的 Der Abend 算接近', () => {
    expect(shadowMatch('der Abend', 'Der Abend')).toBe(true)
    expect(shadowMatch('der Abend', 'der Abend')).toBe(true)
    expect(shadowMatch('der Abend', 'Der abend')).toBe(true)
    expect(shadowMatch('der Abend', 'Abend')).toBe(true)
    expect(transcribed('Der Abend', 'der Abend')).toBe(false)
    expect(transcribed('der Abend', 'der Abend')).toBe(true)
  })

  it('变音和 ß 仍然宽松，只是大小写不参与', () => {
    expect(shadowMatch('Straße', 'strasse')).toBe(true)
    expect(shadowMatch('Straße', 'STRASSE')).toBe(true)
    expect(shadowMatch('Äpfel', 'AEPFEL')).toBe(true)
    expect(shadowMatch('Maß', 'MASS')).toBe(true)
  })

  it('打字评分仍然区分大小写', () => {
    expect(transcribed('Haus', 'Haus')).toBe(true)
    expect(transcribed('haus', 'Haus')).toBe(false)
    expect(transcribed('HAUS', 'Haus')).toBe(false)
    expect(transcribed('strasse', 'Straße')).toBe(false)
    expect(transcribed('Strasse', 'Straße')).toBe(true)
    expect(shadowMatch('Haus', 'haus')).toBe(true)
  })
})

describe('跟读去掉标点后再比', () => {
  it('先统一小写，再删掉两边的标点', () => {
    expect(normalizeShadowText('Haus!')).toBe('haus')
    expect(normalizeShadowText('„Guten Tag!“')).toBe('guten tag')
    expect(normalizeShadowText('Wie geht\'s?')).toBe('wie gehts')
    expect(shadowMatch('Haus!', 'haus')).toBe(true)
    expect(shadowMatch('„Guten Tag!“', 'guten tag')).toBe(true)
    expect(shadowMatch('Guten Tag.', 'GUTEN TAG')).toBe(true)
  })

  it("删掉撇号后 geht's 变成 gehts，不是 geht s；另一侧的 geht s 靠去空格仍能对上", () => {
    expect(normalizeShadowText("geht's")).toBe('gehts')
    expect(normalizeShadowText('geht’s')).toBe('gehts')
    expect(normalizeShadowText("Wie geht's?")).toBe('wie gehts')
    expect(normalizeShadowText('wie geht s')).toBe('wie geht s')
    expect(shadowMatch("Wie geht's?", 'wie gehts')).toBe(true)
    expect(shadowMatch("Wie geht's?", 'wie geht s')).toBe(true)
    expect(shadowMatch('wie gehts', "Wie geht's?")).toBe(true)
  })

  it('德语变音和 ß 在折叠后保留为已有的 ae/oe/ue/ss，不当成标点丢掉', () => {
    expect(normalizeShadowText('Äpfel')).toBe('aepfel')
    expect(normalizeShadowText('Straße!')).toBe('strasse')
    expect(normalizeShadowText('Größe')).toBe('groesse')
    expect(shadowMatch('Straße!', 'strasse')).toBe(true)
    expect(shadowMatch('Äpfel?', 'AEPFEL')).toBe(true)
  })

  it('词条跟读和例句跟读用同一套比对', () => {
    expect(shadowMatch('der Zug.', 'DER ZUG')).toBe(true)
    expect(shadowMatch('Das ist ein Haus!', 'das ist ein haus')).toBe(true)
    expect(shadowMatch('„Guten Morgen.“', 'guten morgen')).toBe(true)
  })

  it('中文和排版标点也会被去掉', () => {
    expect(normalizeShadowText('Hallo……')).toBe('hallo')
    expect(normalizeShadowText('（Haus）')).toBe('haus')
    expect(shadowMatch('Hallo——', 'hallo')).toBe(true)
  })
})

import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { analyzeWord, buildWordMaps } from './word-structure'

const maps = buildWordMaps([
  { categoryId: 'alltag', german: 'das Kind', zh: '孩子' },
  { categoryId: 'alltag', german: 'der Garten', zh: '花园' },
  { categoryId: 'alltag', german: 'das Mädchen', zh: '女孩' },
  { categoryId: 'alltag', german: 'der Hund', zh: '狗' },
  { categoryId: 'alltag', german: 'das Haus', zh: '房子' },
  { categoryId: 'alltag', german: 'der Freund', zh: '朋友' },
  { categoryId: 'alltag', german: 'die Freundschaft', zh: '友谊' },
  { categoryId: 'alltag', german: 'die Wohnung', zh: '住宅' },
  { categoryId: 'alltag', german: 'der Lehrer', zh: '老师' },
  { categoryId: 'alltag', german: 'die Lehrerin', zh: '女老师' },
  { categoryId: 'verben', german: 'lehren', zh: '教' },
  { categoryId: 'alltag', german: 'das Fenster', zh: '窗户' },
  { categoryId: 'verben', german: 'spielen', zh: '玩耍' },
  { categoryId: 'verben', german: 'stehen', zh: '站立' },
  { categoryId: 'verben', german: 'verstehen', zh: '理解' },
  { categoryId: 'verben', german: 'aufstehen', zh: '起床' },
  { categoryId: 'verben', german: 'schnell', zh: '快的' },
])

const texts = (w: string) => analyzeWord(w, maps).map((s) => s.text)

describe('analyzeWord 词素拆分', () => {
  it('冠词按性别着色段 + 复合词词根/连接音，末词根定冠词', () => {
    const segs = analyzeWord('der Kindergarten', maps)
    expect(segs[0]).toMatchObject({ text: 'der', kind: 'article-m', gender: 'm' })
    expect(texts('der Kindergarten')).toEqual(['der', 'Kind', 'er', 'garten'])
    expect(segs.some((s) => s.kind === 'connector' && s.text === 'er')).toBe(true)
    expect(segs.find((s) => s.text.toLowerCase().startsWith('kind'))?.gloss).toBe('孩子')
    const last = segs.at(-1)
    expect(last).toMatchObject({ text: 'garten', gender: 'm', label: '末词根 · 定冠词' })
  })

  it('指小词尾 -chen 独立成段并标中性', () => {
    const segs = analyzeWord('das Mädchen', maps)
    expect(segs[0].kind).toBe('article-n')
    expect(segs[1].text).toBe('Mäd')
    expect(segs.at(-1)).toMatchObject({ text: 'chen', kind: 'diminutive', gender: 'n' })
  })

  it('名词派生词尾决定冠词：-ung → die，-schaft → die', () => {
    expect(analyzeWord('die Wohnung', maps).at(-1)).toMatchObject({ text: 'ung', kind: 'noun-suffix', gender: 'f' })
    expect(analyzeWord('Freundschaft', maps).at(-1)).toMatchObject({ text: 'schaft', gender: 'f' })
  })

  it('施动 -er → der，-in → die；不误切 Fenster', () => {
    expect(analyzeWord('Lehrer', maps).at(-1)).toMatchObject({ text: 'er', gender: 'm' })
    expect(analyzeWord('Lehrerin', maps).at(-1)).toMatchObject({ text: 'in', gender: 'f' })
    expect(analyzeWord('Fenster', maps)).toHaveLength(1)
  })

  it('动词：不定式 -en、第三人称 -t、不可分/可分前缀', () => {
    expect(texts('spielen')).toEqual(['spiel', 'en'])
    expect(texts('spielt')).toEqual(['spiel', 't'])
    const ver = analyzeWord('verstehen', maps)
    expect(ver.map((s) => s.text)).toEqual(['ver', 'steh', 'en'])
    expect(ver[0]).toMatchObject({ kind: 'prefix', label: '不可分前缀' })
    const auf = analyzeWord('aufstehen', maps)
    expect(auf.map((s) => s.text)).toEqual(['auf', 'steh', 'en'])
    expect(auf[0]).toMatchObject({ kind: 'prefix', label: '可分前缀' })
  })

  it('形容词最高级 -sten 独立成段', () => {
    const segs = analyzeWord('schnellsten', maps)
    expect(segs.map((s) => s.text)).toEqual(['schnell', 'sten'])
    expect(segs.at(-1)?.kind).toBe('adj-ending')
  })

  it('复数词尾：Kindern → Kind + ern（全词非词库词）', () => {
    const segs = analyzeWord('Kindern', maps)
    expect(segs.map((s) => s.text)).toEqual(['Kind', 'ern'])
    expect(segs.at(-1)?.kind).toBe('plural')
  })

  it('普通单根词：带冠词两段，裸词一段', () => {
    expect(analyzeWord('der Hund', maps)).toHaveLength(2)
    expect(analyzeWord('Hund', maps)).toHaveLength(1)
  })

  it('buildWordMaps 从词库条目建 lemma/gloss/verb stems/genders', () => {
    expect(maps.lemmaSet.has('kind')).toBe(true)
    expect(maps.glosses.get('kind')).toBe('孩子')
    expect(maps.stems.has('spiel')).toBe(true)
    expect(maps.genders.get('garten')).toBe('m')
    expect(maps.genders.get('wohnung')).toBe('f')
  })

  it('WordBreakdown 用 SVG 引线、整体左对齐且词段不换行', () => {
    const src = readFileSync(
      fileURLToPath(new URL('../components/WordBreakdown.tsx', import.meta.url)),
      'utf8',
    )
    expect(src).toContain('<svg')
    expect(src).toContain('justify-start')
    expect(src).not.toContain('justify-center')
    expect(src).toContain('flex-nowrap')
    expect(src).toContain('whitespace-nowrap')
  })
})

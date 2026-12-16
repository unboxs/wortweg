import { describe, expect, it } from 'vitest'
import { analyzeWord, buildWordMaps } from './word-structure'

const maps = buildWordMaps([
  { categoryId: 'alltag', german: 'das Kind', zh: '孩子' },
  { categoryId: 'alltag', german: 'der Garten', zh: '花园' },
  { categoryId: 'alltag', german: 'das Mädchen', zh: '女孩' },
  { categoryId: 'verben', german: 'spielen', zh: '玩耍' },
  { categoryId: 'verben', german: 'schnell', zh: '快的' },
  { categoryId: 'alltag', german: 'der Hund', zh: '狗' },
])

describe('analyzeWord 词素拆分', () => {
  it('冠词按性别着色段 + 复合词词根/连接音', () => {
    const segs = analyzeWord('der Kindergarten', maps)
    expect(segs[0]).toMatchObject({ text: 'der', kind: 'article-m' })
    const texts = segs.map((s) => s.text)
    expect(texts).toContain('Kind')
    expect(texts).toContain('garten')
    expect(segs.some((s) => s.kind === 'connector' && s.text === 'er')).toBe(true)
    const kinder = segs.find((s) => s.text.toLowerCase().startsWith('kind'))
    expect(kinder?.gloss).toBe('孩子')
  })

  it('指小词尾 -chen 独立成段', () => {
    const segs = analyzeWord('das Mädchen', maps)
    expect(segs[0].kind).toBe('article-n')
    expect(segs.at(-1)).toMatchObject({ text: 'chen', kind: 'diminutive' })
    expect(segs[1].text).toBe('Mäd')
  })

  it('动词词尾：不定式 -en、第三人称 -t', () => {
    const inf = analyzeWord('spielen', maps)
    expect(inf.map((s) => s.text)).toEqual(['spiel', 'en'])
    expect(inf.at(-1)?.kind).toBe('verb-ending')
    const third = analyzeWord('spielt', maps)
    expect(third.map((s) => s.text)).toEqual(['spiel', 't'])
  })

  it('形容词最高级 -sten 独立成段', () => {
    const segs = analyzeWord('schnellsten', maps)
    expect(segs.map((s) => s.text)).toEqual(['schnell', 'sten'])
    expect(segs.at(-1)?.kind).toBe('adj-ending')
  })

  it('普通单根词只返回一段（组件不渲染标注）', () => {
    expect(analyzeWord('der Hund', maps)).toHaveLength(2) // 冠词+词根两段
    expect(analyzeWord('Hund', maps)).toHaveLength(1)
  })

  it('buildWordMaps 从词库条目建 lemma/gloss/verb stems', () => {
    expect(maps.lemmaSet.has('kind')).toBe(true)
    expect(maps.lemmaSet.has('garten')).toBe(true)
    expect(maps.glosses.get('kind')).toBe('孩子')
    expect(maps.stems.has('spiel')).toBe(true)
  })
})

import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { classifyWord, groupForOverview } from './word-classify'
import { buildWordMaps } from './word-structure'

const maps = buildWordMaps([
  { categoryId: 'alltag', german: 'der Garten', zh: '花园' },
  { categoryId: 'alltag', german: 'die Wohnung', zh: '住宅' },
  { categoryId: 'alltag', german: 'das Mädchen', zh: '女孩' },
  { categoryId: 'alltag', german: 'das Kind', zh: '孩子' },
  { categoryId: 'verben', german: 'spielen', zh: '玩耍' },
  { categoryId: 'verben', german: 'aufstehen', zh: '起床' },
  { categoryId: 'verben', german: 'beachtlich', zh: '可观的' },
  { categoryId: 'verben', german: 'beachten', zh: '注意' },
])

describe('classifyWord 章节概览分类', () => {
  it('名词按冠词/词尾/末词根定性别', () => {
    expect(classifyWord({ german: 'der Garten' }, maps)).toEqual({ pos: 'noun', gender: 'm' })
    expect(classifyWord({ german: 'die Wohnung' }, maps)).toEqual({ pos: 'noun', gender: 'f' })
    expect(classifyWord({ german: 'das Mädchen' }, maps)).toEqual({ pos: 'noun', gender: 'n' })
    expect(classifyWord({ german: 'Kindergarten' }, maps)).toEqual({ pos: 'noun', gender: 'm' })
  })

  it('动词与形容词靠构词判断', () => {
    expect(classifyWord({ german: 'spielen' }, maps).pos).toBe('verb')
    expect(classifyWord({ german: 'aufstehen' }, maps).pos).toBe('verb')
    expect(classifyWord({ german: 'beachtlich' }, maps).pos).toBe('adjective')
  })

  it('无法可靠判断的归入其它，不硬猜', () => {
    expect(classifyWord({ german: 'schnell' }, maps).pos).toBe('other')
    expect(classifyWord({ german: 'ja' }, maps).pos).toBe('other')
  })
})

describe('groupForOverview 分组', () => {
  it('名词按阳/阴/中分组在前，动词、形容词、其它随后，空组不出现', () => {
    const groups = groupForOverview(
      [
        { german: 'der Garten', zh: '花园' },
        { german: 'die Wohnung', zh: '住宅' },
        { german: 'das Kind', zh: '孩子' },
        { german: 'spielen', zh: '玩耍' },
        { german: 'beachtlich', zh: '可观的' },
        { german: 'ja', zh: '是' },
      ],
      maps,
    )
    expect(groups.map((g) => g.title)).toEqual([
      '名词 · 阳性 (der)',
      '名词 · 阴性 (die)',
      '名词 · 中性 (das)',
      '动词',
      '形容词',
      '其它（副词/短语）',
    ])
    expect(groups[0].items.map((i) => i.german)).toEqual(['der Garten'])
  })

  it('组内保持传入顺序并保留重温标记', () => {
    const groups = groupForOverview(
      [
        { german: 'das Haus', zh: '房子', review: true },
        { german: 'das Kind', zh: '孩子' },
      ],
      maps,
    )
    const neuter = groups.find((g) => g.id === 'nn')!
    expect(neuter.items.map((i) => i.german)).toEqual(['das Haus', 'das Kind'])
    expect(neuter.items[0].review).toBe(true)
  })

  it('章节进入先显示概览，确认后才开始学习', () => {
    const src = readFileSync(
      fileURLToPath(new URL('../components/BankVocabPanel.tsx', import.meta.url)),
      'utf8',
    )
    expect(src).toContain("setView('overview')")
    expect(src).toContain('本章单词概览')
    expect(src).toContain('开始学习本章')
    expect(src).toContain('startChapterLearning')
  })
})

// 练习小游戏逻辑测试
import { describe, expect, it } from 'vitest'
import {
  uniqueMatchPairs,
  matchRoundSize,
  makeMatchRound,
  gradeMatch,
  matchKeySelection,
  firstUsableSentence,
  entriesWithSentences,
  tokenizeSentence,
  wordKey,
  buildCloze,
  gradeCloze,
  buildSentenceTiles,
  gradeTileOrder,
  tilesCompleteAndCorrect,
  type MatchPair,
} from './practice-games'

describe('uniqueMatchPairs', () => {
  it('丢弃空 german / 空 zh', () => {
    const out = uniqueMatchPairs([
      { german: '', zh: '猫' },
      { german: 'Katze', zh: '   ' },
      { german: 'Katze', zh: '猫' },
    ])
    expect(out).toEqual([{ id: '0', german: 'Katze', zh: '猫' }])
  })

  it('保留首次出现的 german，丢弃后续重复', () => {
    const out = uniqueMatchPairs([
      { german: 'Haus', zh: '房子' },
      { german: ' Haus ', zh: '房屋' },
    ])
    expect(out).toHaveLength(1)
    expect(out[0].zh).toBe('房子')
  })

  it('丢弃与已保留词对 zh 冲突的后续项，保证右列唯一', () => {
    const out = uniqueMatchPairs([
      { german: 'Katze', zh: '猫' },
      { german: 'Hund', zh: '猫' },
      { german: 'Vogel', zh: '鸟' },
    ])
    expect(out.map((p) => p.german)).toEqual(['Katze', 'Vogel'])
  })

  it('id 按保留顺序递增', () => {
    const out = uniqueMatchPairs([
      { german: 'a', zh: '1' },
      { german: 'b', zh: '2' },
      { german: 'c', zh: '3' },
    ])
    expect(out.map((p) => p.id)).toEqual(['0', '1', '2'])
  })
})

describe('matchRoundSize', () => {
  it('0 和 1 返回 0', () => {
    expect(matchRoundSize(0)).toBe(0)
    expect(matchRoundSize(1)).toBe(0)
  })
  it('2–7 返回原值', () => {
    for (const n of [2, 3, 4, 5, 6, 7]) {
      expect(matchRoundSize(n)).toBe(n)
    }
  })
  it('8 及以上封顶为 8', () => {
    expect(matchRoundSize(8)).toBe(8)
    expect(matchRoundSize(20)).toBe(8)
  })
})

describe('makeMatchRound', () => {
  it('少于 2 个唯一词对时返回 null', () => {
    expect(makeMatchRound([])).toBeNull()
    expect(makeMatchRound([{ id: '0', german: 'a', zh: '1' }])).toBeNull()
  })

  it('6 个词对生成 6 左 6 右，右列是中文的排列，左列德语集合匹配', () => {
    const pairs: MatchPair[] = [
      { id: '0', german: 'Katze', zh: '猫' },
      { id: '1', german: 'Hund', zh: '狗' },
      { id: '2', german: 'Vogel', zh: '鸟' },
      { id: '3', german: 'Fisch', zh: '鱼' },
      { id: '4', german: 'Pferd', zh: '马' },
      { id: '5', german: 'Kuh', zh: '牛' },
    ]
    const round = makeMatchRound(pairs)
    expect(round).not.toBeNull()
    const zhSet = new Set(pairs.map((p) => p.zh))
    expect(round!.left).toHaveLength(6)
    expect(round!.right).toHaveLength(6)
    expect(new Set(round!.right)).toEqual(zhSet)
    expect(new Set(round!.left.map((p) => p.german))).toEqual(
      new Set(pairs.map((p) => p.german))
    )
  })

  it('优先使用未用过的词对，不修改传入数组', () => {
    const pairs: MatchPair[] = [
      { id: '0', german: 'a', zh: '1' },
      { id: '1', german: 'b', zh: '2' },
      { id: '2', german: 'c', zh: '3' },
      { id: '3', german: 'd', zh: '4' },
    ]
    const snapshot = JSON.stringify(pairs)
    const round = makeMatchRound(pairs, ['0', '1'])
    expect(round).not.toBeNull()
    expect(round!.pairs).toHaveLength(2)
    expect(round!.pairs.every((p) => p.id !== '0' && p.id !== '1')).toBe(true)
    expect(JSON.stringify(pairs)).toBe(snapshot)
  })

  it('同一中文（同义词）每轮只保留一对，右列不出现两个「说」', () => {
    const pairs: MatchPair[] = [
      { id: '0', german: 'sagen', zh: '说' },
      { id: '1', german: 'sprechen', zh: '说' },
      { id: '2', german: 'gehen', zh: '走' },
      { id: '3', german: 'laufen', zh: '跑' },
    ]
    const round = makeMatchRound(pairs)
    expect(round).not.toBeNull()
    expect(round!.pairs).toHaveLength(3)
    expect(new Set(round!.pairs.map((p) => p.zh)).size).toBe(3)
    expect(round!.right).toHaveLength(3)
    expect(new Set(round!.right).size).toBe(3)
    expect(round!.right).toContain('说')
  })

  it('全部用过时回收完整列表', () => {
    const pairs: MatchPair[] = [
      { id: '0', german: 'a', zh: '1' },
      { id: '1', german: 'b', zh: '2' },
      { id: '2', german: 'c', zh: '3' },
    ]
    const round = makeMatchRound(pairs, ['0', '1', '2'])
    expect(round).not.toBeNull()
    expect(round!.pairs).toHaveLength(3)
  })
})

describe('gradeMatch', () => {
  const pairs: MatchPair[] = [
    { id: '0', german: 'Katze', zh: '猫' },
    { id: '1', german: 'Hund', zh: '狗' },
  ]
  it('正确配对', () => {
    expect(gradeMatch('Katze', '猫', pairs)).toBe('correct')
  })
  it('错误配对', () => {
    expect(gradeMatch('Katze', '狗', pairs)).toBe('wrong')
  })
  it('未选全为 incomplete', () => {
    expect(gradeMatch(null, '猫', pairs)).toBe('incomplete')
    expect(gradeMatch('Katze', null, pairs)).toBe('incomplete')
    expect(gradeMatch('', '', pairs)).toBe('incomplete')
  })
})

describe('firstUsableSentence', () => {
  it('优先使用 examples[0].de', () => {
    const s = firstUsableSentence({
      german: 'Katze',
      example: '备用句',
      examples: [{ de: 'Die Katze schläft.', zh: '猫在睡觉。' }],
    })
    expect(s).not.toBeNull()
    expect(s!.de).toBe('Die Katze schläft.')
    expect(s!.zh).toBe('猫在睡觉。')
  })

  it('examples 里 de 为空的项被跳过，回退到 example', () => {
    const s = firstUsableSentence({
      german: 'Katze',
      example: 'Die Katze läuft.',
      examples: [{ de: '   ' }, { de: '' }],
    })
    expect(s!.de).toBe('Die Katze läuft.')
  })

  it('两者都无可用句时返回 null，不造句', () => {
    expect(firstUsableSentence({ german: 'Katze' })).toBeNull()
    expect(
      firstUsableSentence({ german: 'Katze', example: '  ', examples: [{ de: '' }] })
    ).toBeNull()
  })

  it('audioName 仅在所选例句带音频时附带', () => {
    const withAudio = firstUsableSentence({
      german: 'Katze',
      examples: [{ de: 'Die Katze schläft.', audioName: 'katze1.mp3' }],
    })
    expect(withAudio!.audioName).toBe('katze1.mp3')

    const noAudio = firstUsableSentence({
      german: 'Katze',
      examples: [{ de: 'Die Katze schläft.' }],
    })
    expect(noAudio!.audioName).toBeUndefined()
  })

  it('sourceDeckId 仅在词条带 deck 且所选例句带音频时附带', () => {
    const both = firstUsableSentence({
      german: 'Katze',
      sourceDeckId: 'deck-1',
      examples: [{ de: 'Die Katze schläft.', audioName: 'a.mp3' }],
    })
    expect(both!.sourceDeckId).toBe('deck-1')

    const noAudioOnSentence = firstUsableSentence({
      german: 'Katze',
      sourceDeckId: 'deck-1',
      examples: [{ de: 'Die Katze schläft.' }],
    })
    expect(noAudioOnSentence!.sourceDeckId).toBeUndefined()

    const noDeck = firstUsableSentence({
      german: 'Katze',
      examples: [{ de: 'Die Katze schläft.', audioName: 'a.mp3' }],
    })
    expect(noDeck!.sourceDeckId).toBeUndefined()
  })
})

describe('entriesWithSentences', () => {
  it('只保留有可用例句的词条', () => {
    const entries = [
      { german: 'Katze', examples: [{ de: 'Die Katze schläft.' }] },
      { german: 'Hund' },
      { german: 'Vogel', example: 'Der Vogel singt.' },
      { german: 'Fisch', example: '   ' },
    ]
    const kept = entriesWithSentences(entries)
    expect(kept.map((e) => e.german)).toEqual(['Katze', 'Vogel'])
  })
})

describe('tokenizeSentence / wordKey', () => {
  it('按空白切分并保留标点', () => {
    expect(tokenizeSentence('Ich gehe nach Hause.')).toEqual([
      'Ich',
      'gehe',
      'nach',
      'Hause.',
    ])
    expect(tokenizeSentence('   ')).toEqual([])
  })
  it('wordKey 去掉首尾标点，保留内部连字符与变音', () => {
    expect(wordKey('Hause.')).toBe('Hause')
    expect(wordKey('"Katze",')).toBe('Katze')
    expect(wordKey('Schokoladen-Kuchen')).toBe('Schokoladen-Kuchen')
    expect(wordKey('Straße,')).toBe('Straße')
  })
})

describe('buildCloze', () => {
  it('目标词组作为连续 token 出现时整体挖空', () => {
    const c = buildCloze('Die Katze sitzt auf dem Sofa.', 'die Katze')
    expect(c).not.toBeNull()
    expect(c!.answer).toBe('Die Katze')
    expect(c!.display).toBe('＿＿＿ sitzt auf dem Sofa.')
  })

  it('目标为单个名词时挖空出现的形态', () => {
    const c = buildCloze('Die Katze sitzt auf dem Sofa.', 'Katze')
    expect(c!.answer).toBe('Katze')
  })

  it('目标未出现时挖空实义词而非功能词', () => {
    const c = buildCloze('Wir gehen in den Park.', 'das Auto')
    expect(c).not.toBeNull()
    expect(['Park.', 'gehen']).toContain(c!.answer)
    expect(['in', 'den', 'Wir']).not.toContain(c!.answer)
  })

  it('display 含全角下划线占位符', () => {
    const c = buildCloze('Ich gehe nach Hause.', 'Haus')
    expect(c!.display).toContain('＿＿＿')
  })

  it('空句子返回 null', () => {
    expect(buildCloze('   ', 'Haus')).toBeNull()
  })
})

describe('gradeCloze', () => {
  it('大小写敏感：haus 不匹配 Haus，Haus 匹配', () => {
    expect(gradeCloze('haus', 'Haus')).toBe(false)
    expect(gradeCloze('Haus', 'Haus')).toBe(true)
  })
  it('变音与 ß 灵活', () => {
    expect(gradeCloze('Kaese', 'Käse')).toBe(true)
    expect(gradeCloze('Strasse', 'Straße')).toBe(true)
  })
  it('允许多余空格', () => {
    expect(gradeCloze('  Haus  ', 'Haus')).toBe(true)
  })
})

describe('buildSentenceTiles', () => {
  it('少于 3 个 token 返回 null', () => {
    expect(buildSentenceTiles('Ich gehe.')).toBeNull()
    expect(buildSentenceTiles('Hallo Welt, hallo')).not.toBeNull()
  })

  it('tiles 与 answer 等长，且是同一组 token 的排列', () => {
    const r = buildSentenceTiles('Ich gehe nach Hause.')
    expect(r).not.toBeNull()
    expect(r!.tiles).toHaveLength(r!.answer.length)
    expect(r!.answer).toEqual(['Ich', 'gehe', 'nach', 'Hause.'])
    expect([...r!.tiles].sort()).toEqual([...r!.answer].sort())
  })

  it('不返回已解棋盘，且不修改原 token 顺序', () => {
    const sentence = 'Ich gehe nach Hause.'
    const r = buildSentenceTiles(sentence)
    expect(r!.tiles.join(' ')).not.toBe(r!.answer.join(' '))
    // answer 保持原始顺序
    expect(r!.answer.join(' ')).toBe(sentence)
  })
})

describe('gradeTileOrder / tilesCompleteAndCorrect', () => {
  const answer = ['Ich', 'gehe', 'nach', 'Hause.']
  it('顺序完全一致才正确', () => {
    expect(gradeTileOrder(['Ich', 'gehe', 'nach', 'Hause.'], answer)).toBe(true)
    expect(gradeTileOrder(['gehe', 'Ich', 'nach', 'Hause.'], answer)).toBe(false)
  })
  it('长度不同为 false', () => {
    expect(gradeTileOrder(['Ich', 'gehe'], answer)).toBe(false)
  })
  it('标点必须留在 token 上', () => {
    expect(gradeTileOrder(['Ich', 'gehe', 'nach', 'Hause'], answer)).toBe(false)
  })
  it('tilesCompleteAndCorrect 与 gradeTileOrder 行为一致', () => {
    expect(tilesCompleteAndCorrect(['Ich', 'gehe', 'nach', 'Hause.'], answer)).toBe(true)
    expect(tilesCompleteAndCorrect(['Ich', 'gehe', 'Hause.', 'nach'], answer)).toBe(false)
  })
})

describe('matchKeySelection 连线键盘快捷键', () => {
  it('左列数字键、右列字母键按序映射，大小写不敏感', () => {
    expect(matchKeySelection('1', 4, 4)).toEqual({ side: 'de', index: 0 })
    expect(matchKeySelection('4', 4, 4)).toEqual({ side: 'de', index: 3 })
    expect(matchKeySelection('q', 4, 4)).toEqual({ side: 'zh', index: 0 })
    expect(matchKeySelection('T', 5, 5)).toEqual({ side: 'zh', index: 4 })
    expect(matchKeySelection('Z', 8, 8)).toEqual({ side: 'zh', index: 5 })
  })

  it('越界与无关按键返回 null', () => {
    expect(matchKeySelection('5', 4, 4)).toBeNull()
    expect(matchKeySelection('e', 4, 2)).toBeNull()
    expect(matchKeySelection('x', 8, 8)).toBeNull()
    expect(matchKeySelection('Enter', 8, 8)).toBeNull()
  })
})

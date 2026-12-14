import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { isHeadKnown, masteredHeads, wordHeadKey } from './word-mastery'

describe('word-mastery 统一词形', () => {
  it('去冠词后归一：der Käse / Käse / Kaese 同键', () => {
    expect(wordHeadKey('der Käse')).toBe(wordHeadKey('Käse'))
    expect(wordHeadKey('der Käse')).toBe(wordHeadKey('Kaese'))
    expect(wordHeadKey('die Schule')).toBe(wordHeadKey('Schule'))
  })

  it('bankLearned 键、Goldlist 词与课程词汇入同一已会集合', () => {
    const heads = masteredHeads({
      bankLearned: ['a1::der Käse', 'a2::Haus'],
      goldlistGerman: ['die Schule', 'laufen'],
      courseGerman: ['der Apfel'],
    })
    expect(isHeadKnown(heads, 'Käse')).toBe(true)
    expect(isHeadKnown(heads, 'Haus')).toBe(true)
    expect(isHeadKnown(heads, 'Schule')).toBe(true)
    expect(isHeadKnown(heads, 'Apfel')).toBe(true)
    expect(isHeadKnown(heads, 'Brot')).toBe(false)
  })

  it('Study 源码：Anki 与探索按统一词形去重，首页有今日计划', () => {
    const src = readFileSync(
      fileURLToPath(new URL('../pages/Study.tsx', import.meta.url)),
      'utf8',
    )
    expect(src).toContain('masteredHeads({')
    expect(src).toContain('knownHeads.has(wordHeadKey(note.german))')
    expect(src).toContain('knownHeads.has(wordHeadKey(e.german))')
    expect(src).toContain('deckKnownCounts')
    expect(src).toContain('今日计划')
  })
})

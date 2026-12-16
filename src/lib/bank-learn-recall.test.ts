import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

describe('背单词学习轮遮挡回忆', () => {
  const src = readFileSync(
    fileURLToPath(new URL('../components/BankVocabPanel.tsx', import.meta.url)),
    'utf8',
  )

  it('仅 learn1 照抄首见，乱序/筛选轮遮挡词形提取', () => {
    expect(src).toContain("recall={phase !== 'learn1'}")
    expect(src).toContain('凭发音和释义，写出这个德语词')
    expect(src).toContain('word.example && revealed')
  })

  it('揭晓前打对才记认识；错两次或点不会才揭晓，揭晓照打仍记不会', () => {
    expect(src).toContain('knownOnCorrect')
    expect(src).toContain('if (next >= 2)')
    expect(src).toContain('setRevealed(true)')
    expect(src).toContain('revealForRetry')
  })

  it('绑定轮走纯中文提取：不自动播发音，靠发音答对不算绑定，同义词接受', () => {
    expect(src).toContain('if (!recall) play(word.german)')
    expect(src).toContain('!revealed && !heard')
    expect(src).toContain('matchesAnswer')
    expect(src).toContain('synonymsByZh')
    expect(src).toContain('也可以说')
  })
})

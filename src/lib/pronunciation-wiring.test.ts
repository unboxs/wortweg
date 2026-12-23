import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const src = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8')

describe('德语发音覆盖（加深读音印象）', () => {
  it('连线选中德语即朗读：测试内连线与独立连线（含课程连线）', () => {
    const panel = src('../components/BankVocabPanel.tsx')
    expect(panel).toContain("if (side === 'de') play?.(value)")
    expect(panel).toContain('play={play}')
    const match = src('../components/MatchGame.tsx')
    expect(match).toContain("if (side === 'de') speakWord(value)")
    expect(match).toContain('useSpeech')
  })

  it('章节概览每个词都可点朗读', () => {
    const panel = src('../components/BankVocabPanel.tsx')
    expect(panel).toContain('onClick={() => play(it.german)}')
    expect(panel).toContain('aria-label={`朗读 ${it.german}`}')
  })
})

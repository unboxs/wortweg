import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

describe('背单词线路图当前章定位', () => {
  it('进入 tab 时把当前章滚到屏幕中心，而非仅滚到可见边缘', () => {
    const src = readFileSync(
      fileURLToPath(new URL('../components/BankVocabPath.tsx', import.meta.url)),
      'utf8',
    )
    expect(src).toContain("block: 'center'")
    expect(src).not.toContain("block: 'nearest'")
    expect(src).toContain('currentRef.current')
  })
})

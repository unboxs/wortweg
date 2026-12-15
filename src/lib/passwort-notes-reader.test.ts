import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { asStringList } from '../components/PasswortNoteReader'

describe('PasswortNoteReader notes_zh 归一（白屏回归）', () => {
  it('字符串按段切分、数组透传字符串项、其它给空（不抛错）', () => {
    expect(asStringList('第一段。\n第二段。\n\n第三段。')).toEqual(['第一段。', '第二段。', '第三段。'])
    expect(asStringList(['甲', '乙', 42, ''])).toEqual(['甲', '乙'])
    expect(asStringList(undefined)).toEqual([])
    expect(asStringList(null)).toEqual([])
    expect(asStringList({})).toEqual([])
    expect(asStringList('')).toEqual([])
  })

  it('真实生成数据 a1-l1-1：notes_zh 为字符串且能归一出段落', () => {
    const raw = readFileSync(
      fileURLToPath(new URL('../../public/passwort-notes/lessons/a1-l1-1.json', import.meta.url)),
      'utf8',
    )
    const lesson = JSON.parse(raw) as { sections: Array<{ notes_zh?: unknown }> }
    const first = lesson.sections.map((s) => asStringList(s.notes_zh)).find((xs) => xs.length > 0)
    expect(first).toBeTruthy()
  })

  it('组件渲染不再对 notes_zh 直接 .map', () => {
    const src = readFileSync(
      fileURLToPath(new URL('../components/PasswortNoteReader.tsx', import.meta.url)),
      'utf8',
    )
    expect(src).not.toContain('(sec.notes_zh ?? []).map')
    expect(src).toContain('asStringList(sec.notes_zh)')
  })
})

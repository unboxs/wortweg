import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { classifyDrillKey, judgeTypedEnter, typedAnswerMatches } from './drill-shortcuts'

const root = join(import.meta.dirname, '../..')

describe('COM-30 live match + shortcuts', () => {
  it('live match uses transcribed: prefix is not a match, umlaut flexible, case-sensitive', () => {
    expect(typedAnswerMatches('Hau', 'Haus')).toBe(false)
    expect(typedAnswerMatches('Haus', 'Haus')).toBe(true)
    expect(typedAnswerMatches('fuer', 'für')).toBe(true)
    expect(typedAnswerMatches('haus', 'Haus')).toBe(false)
    expect(typedAnswerMatches('', 'Haus')).toBe(false)
  })

  it('Enter: match advances, non-empty mismatch is wrong, empty ignored, wrong-showing continues, composing ignored', () => {
    expect(judgeTypedEnter({ typed: 'Haus', answer: 'Haus', wrongShowing: false, isComposing: false })).toBe('advance')
    expect(judgeTypedEnter({ typed: 'Hund', answer: 'Haus', wrongShowing: false, isComposing: false })).toBe('wrong')
    expect(judgeTypedEnter({ typed: '  ', answer: 'Haus', wrongShowing: false, isComposing: false })).toBe('ignore')
    expect(judgeTypedEnter({ typed: 'x', answer: 'Haus', wrongShowing: true, isComposing: false })).toBe('continue')
    expect(judgeTypedEnter({ typed: 'Haus', answer: 'Haus', wrongShowing: false, isComposing: true })).toBe('ignore')
  })

  it('Alt+R replays, Alt+U records 不会 when allowed, Space is never replay', () => {
    const ctx = { inTextInput: true, allowUnknown: true, allowMcDigits: false }
    expect(classifyDrillKey({ key: 'r', code: 'KeyR', altKey: true }, ctx)).toBe('replay')
    expect(classifyDrillKey({ key: 'u', code: 'KeyU', altKey: true }, ctx)).toBe('unknown')
    expect(classifyDrillKey({ key: ' ', code: 'Space', altKey: false }, ctx)).toBe('none')
    expect(classifyDrillKey({ key: 'u', code: 'KeyU', altKey: true }, { ...ctx, allowUnknown: false })).toBe('none')
    // AltGr (ctrl+alt) types characters
    expect(classifyDrillKey({ key: 'r', code: 'KeyR', altKey: true, ctrlKey: true }, ctx)).toBe('none')
  })

  it('digits 1-4 choose MC only when not typing in an input; bare letters ignored', () => {
    expect(classifyDrillKey({ key: '2', altKey: false }, { inTextInput: false, allowUnknown: false, allowMcDigits: true })).toBe('mc-2')
    expect(classifyDrillKey({ key: '2', altKey: false }, { inTextInput: true, allowUnknown: false, allowMcDigits: true })).toBe('none')
    expect(classifyDrillKey({ key: 's', altKey: false }, { inTextInput: true, allowUnknown: true, allowMcDigits: true })).toBe('none')
  })

  it('背单词: learn card has typing + 这个不会，记录 and no 认识 button; tests have the button; no 650ms correct delay; no 提交', () => {
    const panel = readFileSync(join(root, 'src/components/BankVocabPanel.tsx'), 'utf8')
    expect(panel).toContain('placeholder="打出这个德语词"')
    expect(panel).toContain('这个不会，记录')
    expect(panel).not.toMatch(/>\s*认识\s*</)
    expect(panel).not.toMatch(/>\s*不认识\s*</)
    expect(panel).not.toContain('setTimeout(advanceTest, 650)')
    expect(panel).not.toMatch(/>\s*提交\s*</)
    expect(panel).toContain('Alt+U 这个不会，记录')
    expect(panel).toContain('recordTestDontKnow')
    // pipeline still present
    expect(panel).toContain('startChapterSession')
    expect(panel).toContain('正序、乱序学一轮')
  })

  it('CoursePlayer typed write/cloze live-match and no 提交', () => {
    const cp = readFileSync(join(root, 'src/pages/CoursePlayer.tsx'), 'utf8')
    expect(cp).toContain('useCourseTypedKeys')
    expect(cp).toContain('markCorrectNow')
    expect(cp).not.toMatch(/>\s*提交\s*</)
  })
})

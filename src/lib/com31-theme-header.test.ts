import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { nextTheme, normalizeTheme, resolveDark } from './theme-mode'
import {
  countDistinctLearnedWords,
  mobileHeaderStatsText,
  nextOpenStreak,
  recordAppOpen,
} from './open-days'
import { bankLearnedKey } from './bank-learned'

const root = join(import.meta.dirname, '../..')

describe('COM-31 theme', () => {
  it('invalid/missing → dark; dark/light/auto kept', () => {
    expect(normalizeTheme(undefined)).toBe('dark')
    expect(normalizeTheme('weird')).toBe('dark')
    expect(normalizeTheme('light')).toBe('light')
    expect(normalizeTheme('auto')).toBe('auto')
  })
  it('auto resolves from system; explicit modes ignore system', () => {
    expect(resolveDark('auto', true)).toBe(true)
    expect(resolveDark('auto', false)).toBe(false)
    expect(resolveDark('light', true)).toBe(false)
    expect(resolveDark('dark', false)).toBe(true)
  })
  it('toggle cycles 白天 → 夜晚 → 自动 → 白天', () => {
    expect(nextTheme('light')).toBe('dark')
    expect(nextTheme('dark')).toBe('auto')
    expect(nextTheme('auto')).toBe('light')
  })
})

describe('COM-31 open-day streak + learned count', () => {
  it('first open 1, same day unchanged, yesterday +1, gap resets to 1', () => {
    expect(nextOpenStreak(null, '2026-12-09', '2026-12-08')).toEqual({ lastOpenDay: '2026-12-09', streak: 1 })
    expect(nextOpenStreak({ lastOpenDay: '2026-12-09', streak: 3 }, '2026-12-09', '2026-12-08').streak).toBe(3)
    expect(nextOpenStreak({ lastOpenDay: '2026-12-08', streak: 3 }, '2026-12-09', '2026-12-08').streak).toBe(4)
    expect(nextOpenStreak({ lastOpenDay: '2026-12-05', streak: 9 }, '2026-12-09', '2026-12-08').streak).toBe(1)
  })

  it('recordAppOpen persists across calls', () => {
    const mem = { data: '' as string, getItem: () => mem.data || null, setItem: (_k: string, v: string) => { mem.data = v } }
    const d1 = new Date(2026, 11, 8, 10)
    const d2 = new Date(2026, 11, 9, 10)
    expect(recordAppOpen(mem, d1)).toBe(1)
    expect(recordAppOpen(mem, d1)).toBe(1)
    expect(recordAppOpen(mem, d2)).toBe(2)
  })

  it('learned = bank learned ∪ mastered list entries, deduped by normalized German', () => {
    const bank = [bankLearnedKey('a1', 'Haus'), bankLearnedKey('b1', 'das Haus'), bankLearnedKey('a1', 'für')]
    const lists = [
      { entries: [{ german: 'Haus', mastered: true }, { german: 'fuer', mastered: true }, { german: 'Baum', mastered: true }, { german: 'Katze', mastered: false }] },
    ]
    // Haus (x3 incl. 'das Haus' differs? keep check), für/fuer same, Baum new → distinct
    const n = countDistinctLearnedWords(bank, lists)
    expect(n).toBe(4) // 'haus', 'das haus', 'fur', 'baum'
  })

  it('header copy template exact', () => {
    expect(mobileHeaderStatsText(3, 42, 5)).toBe('已经连续打开3天，学过单词42个，你的水平大概是5级')
  })
})

describe('COM-31 source checks', () => {
  it('settings has 白天/夜晚/自动 stacked icon-above-label; no 亮色/深色 labels', () => {
    const s = readFileSync(join(root, 'src/pages/Settings.tsx'), 'utf8')
    expect(s).toContain('THEME_ORDER.map')
    expect(s).toContain('flex-col items-center')
    expect(s).toContain('whitespace-nowrap')
    expect(s).not.toContain('亮色')
    expect(s).not.toMatch(/>\s*深色\s*</)
  })
  it('mobile header left replaced with stats, desktop brand kept', () => {
    const l = readFileSync(join(root, 'src/components/Layout.tsx'), 'utf8')
    const mobile = l.slice(l.indexOf('移动端顶栏'), l.indexOf('{/* ── 内容 ── */}'))
    expect(mobile).toContain('<MobileHeaderStats />')
    expect(mobile).not.toContain('Goldlist · B1–B2')
    expect(mobile).toContain('<ThemeToggle />')
    expect(l).toContain('Goldlist 蒸馏 · 德语 B1–B2')
  })
})

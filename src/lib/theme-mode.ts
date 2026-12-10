/** COM-31 (t166): 主题 白天 / 夜晚 / 自动。自动 = 跟随系统 prefers-color-scheme。 */
import type { ThemeMode } from '../types'

export const THEME_ORDER: ThemeMode[] = ['light', 'dark', 'auto']

export const THEME_LABEL: Record<ThemeMode, string> = {
  light: '白天',
  dark: '夜晚',
  auto: '自动',
}

/** Invalid / missing persisted value → dark (today's default). Existing dark/light kept. */
export function normalizeTheme(v: unknown): ThemeMode {
  return v === 'light' || v === 'dark' || v === 'auto' ? v : 'dark'
}

export function resolveDark(theme: ThemeMode, systemPrefersDark: boolean): boolean {
  if (theme === 'auto') return systemPrefersDark
  return theme === 'dark'
}

/** Header toggle cycles 白天 → 夜晚 → 自动 → 白天. */
export function nextTheme(theme: ThemeMode): ThemeMode {
  if (theme === 'light') return 'dark'
  if (theme === 'dark') return 'auto'
  return 'light'
}

export function systemPrefersDark(
  matchMedia: ((q: string) => { matches: boolean }) | undefined = typeof window !== 'undefined'
    ? window.matchMedia?.bind(window)
    : undefined,
): boolean {
  if (!matchMedia) return true
  try {
    return matchMedia('(prefers-color-scheme: dark)').matches
  } catch {
    return true
  }
}

/**
 * COM-31 (t166): 手机顶栏「已经连续打开N天」——按日历日记录打开 App 的连续天数。
 * 与学习 streak（streakDays，只在学习/列表动作时更新）分开存储。
 */
import { dayKey, normalizeDe } from './goldlist'
import { loadBankLearned, parseBankLearnedKey, type BankLearnedKey } from './bank-learned'
import { levelOf } from './xp'

export const OPEN_DAYS_STORAGE_KEY = 'wortweg-open-days-v1'

export interface OpenDaysRecord {
  lastOpenDay: string
  streak: number
}

/** yesterday → +1; today → unchanged; gap / first open → 1. */
export function nextOpenStreak(
  prev: OpenDaysRecord | null,
  today: string,
  yesterday: string,
): OpenDaysRecord {
  if (!prev || typeof prev.lastOpenDay !== 'string' || !prev.lastOpenDay) {
    return { lastOpenDay: today, streak: 1 }
  }
  const streak = typeof prev.streak === 'number' && prev.streak > 0 ? Math.floor(prev.streak) : 1
  if (prev.lastOpenDay === today) return { lastOpenDay: today, streak }
  if (prev.lastOpenDay === yesterday) return { lastOpenDay: today, streak: streak + 1 }
  return { lastOpenDay: today, streak: 1 }
}

type RW = Pick<Storage, 'getItem' | 'setItem'>

export function loadOpenDays(storage: Pick<Storage, 'getItem'> = localStorage): OpenDaysRecord | null {
  try {
    const raw = storage.getItem(OPEN_DAYS_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<OpenDaysRecord>
    if (!parsed || typeof parsed.lastOpenDay !== 'string') return null
    return { lastOpenDay: parsed.lastOpenDay, streak: typeof parsed.streak === 'number' ? parsed.streak : 1 }
  } catch {
    return null
  }
}

/** Call once on app shell mount. Returns the current consecutive-open streak. */
export function recordAppOpen(storage: RW = localStorage, now = new Date()): number {
  const today = dayKey(now)
  const yesterday = yesterdayKey(now)
  const next = nextOpenStreak(loadOpenDays(storage), today, yesterday)
  try {
    storage.setItem(OPEN_DAYS_STORAGE_KEY, JSON.stringify(next))
  } catch {
    /* storage unavailable */
  }
  return next.streak
}

/** Local calendar day before `now` (DST-safe: uses date arithmetic, not −24h). */
function yesterdayKey(now: Date): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
  return dayKey(d)
}

/**
 * 学过单词 N 个 = 背单词已学集合 ∪ 列表中 mastered 词条，按 normalizeDe(德语) 去重。
 */
export function countDistinctLearnedWords(
  bankLearned: Iterable<BankLearnedKey>,
  lists: { entries: { german: string; mastered?: boolean }[] }[],
): number {
  const set = new Set<string>()
  for (const key of bankLearned) {
    const parsed = parseBankLearnedKey(key)
    const n = normalizeDe(parsed ? parsed.german : key)
    if (n) set.add(n)
  }
  for (const l of lists) {
    for (const e of l.entries ?? []) {
      if (!e.mastered) continue
      const n = normalizeDe(e.german ?? '')
      if (n) set.add(n)
    }
  }
  return set.size
}

export function mobileHeaderStatsText(openStreak: number, learnedCount: number, level: number): string {
  return `已经连续打开${openStreak}天，学过单词${learnedCount}个，你的水平大概是${level}级`
}

export { loadBankLearned, levelOf }

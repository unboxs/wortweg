/** 大词库「学过」标记：只存在本机 localStorage。 */

export const BANK_LEARNED_STORAGE_KEY = 'wortweg-bank-learned-v1'

export const BANK_LEARNED_CHANGED_EVENT = 'wortweg-bank-learned-changed'

export type BankLearnedKey = string

/** Stable key: categoryId::german (trim). */
export function bankLearnedKey(categoryId: string, german: string): BankLearnedKey {
  return `${categoryId}::${german.trim()}`
}

export function parseBankLearnedKey(key: BankLearnedKey): { categoryId: string; german: string } | null {
  const i = key.indexOf('::')
  if (i <= 0) return null
  const categoryId = key.slice(0, i)
  const german = key.slice(i + 2)
  if (!categoryId || !german) return null
  return { categoryId, german }
}

export function loadBankLearned(storage: Pick<Storage, 'getItem'> = localStorage): Set<BankLearnedKey> {
  try {
    const raw = storage.getItem(BANK_LEARNED_STORAGE_KEY)
    if (!raw) return new Set()
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return new Set()
    return new Set(parsed.filter((k): k is string => typeof k === 'string' && k.includes('::')))
  } catch {
    return new Set()
  }
}

export function saveBankLearned(keys: Iterable<BankLearnedKey>, storage: Pick<Storage, 'setItem'> = localStorage): void {
  const list = [...new Set(keys)]
  storage.setItem(BANK_LEARNED_STORAGE_KEY, JSON.stringify(list))
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(BANK_LEARNED_CHANGED_EVENT))
  }
}

export function markBankLearned(
  keys: BankLearnedKey | BankLearnedKey[],
  storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage,
): Set<BankLearnedKey> {
  const next = loadBankLearned(storage)
  const add = Array.isArray(keys) ? keys : [keys]
  for (const k of add) next.add(k)
  saveBankLearned(next, storage)
  return next
}

export function unmarkBankLearned(
  keys: BankLearnedKey | BankLearnedKey[],
  storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage,
): Set<BankLearnedKey> {
  const next = loadBankLearned(storage)
  const remove = Array.isArray(keys) ? keys : [keys]
  for (const k of remove) next.delete(k)
  saveBankLearned(next, storage)
  return next
}

export function isBankLearned(
  categoryId: string,
  german: string,
  learned: Set<BankLearnedKey>,
): boolean {
  return learned.has(bankLearnedKey(categoryId, german))
}

export function countLearnedInCategory(
  categoryId: string,
  entries: { german: string }[],
  learned: Set<BankLearnedKey>,
): number {
  let n = 0
  for (const e of entries) {
    if (isBankLearned(categoryId, e.german, learned)) n += 1
  }
  return n
}

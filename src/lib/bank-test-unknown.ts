/** COM-34: Pure helpers for test-unknown word handling in 背单词 test phase. */
import type { BankLearnedKey } from './bank-learned'
import { keysLearnedFromStep } from './bank-vocab-round'
import type { BankMatchStep, BankRoundStep, BankWordRef } from './bank-vocab-round'

/** Keys that failed in the current test round (wrong-then-continue, 这个不会, match mismatch). */
export type TestFailedSet = Set<BankLearnedKey>

/**
 * Which keys to mark learned on a correct step, excluding keys that already
 * failed in this test round (COM-34: a failed word cannot be written back
 * by a later correct answer before re-learning).
 */
export function keysToMarkLearnedOnCorrect(
  step: BankRoundStep,
  failed: TestFailedSet,
): BankLearnedKey[] {
  return keysLearnedFromStep(step, true).filter((k) => !failed.has(k))
}

/** The word key to record as test-unknown for a non-match step, or null for match. */
export function testUnknownKeyForStep(step: BankRoundStep): BankLearnedKey | null {
  if (step.kind === 'match') return null
  return step.word.key
}

/**
 * Split a match step's words into clean (never mismatched) vs mismatched,
 * based on the German words the user selected when a mismatch occurred.
 */
export function splitMatchWords(
  step: BankMatchStep,
  mismatchedGermans: string[],
): { clean: BankWordRef[]; mismatched: BankWordRef[] } {
  const mismatchSet = new Set(mismatchedGermans)
  const clean: BankWordRef[] = []
  const mismatched: BankWordRef[] = []
  for (const w of step.words) {
    if (mismatchSet.has(w.german)) mismatched.push(w)
    else clean.push(w)
  }
  return { clean, mismatched }
}

/** t180: persisted test-failed set (survives refresh; separate from 已学过). */
export const BANK_TEST_FAILED_STORAGE_KEY = 'wortweg-bank-test-failed-v1'

export function loadBankTestFailed(
  storage: Pick<Storage, 'getItem'> = localStorage,
): Set<BankLearnedKey> {
  try {
    const raw = storage.getItem(BANK_TEST_FAILED_STORAGE_KEY)
    if (!raw) return new Set()
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return new Set()
    return new Set(parsed.filter((k): k is string => typeof k === 'string' && k.includes('::')))
  } catch {
    return new Set()
  }
}

function saveBankTestFailed(
  keys: Iterable<BankLearnedKey>,
  storage: Pick<Storage, 'setItem'>,
): void {
  const list = [...new Set(keys)]
  storage.setItem(BANK_TEST_FAILED_STORAGE_KEY, JSON.stringify(list))
}

export function addBankTestFailed(
  keys: BankLearnedKey | BankLearnedKey[],
  storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage,
): Set<BankLearnedKey> {
  const next = loadBankTestFailed(storage)
  const add = Array.isArray(keys) ? keys : [keys]
  for (const k of add) next.add(k)
  saveBankTestFailed(next, storage)
  return next
}

export function removeBankTestFailed(
  keys: BankLearnedKey | BankLearnedKey[],
  storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage,
): Set<BankLearnedKey> {
  const next = loadBankTestFailed(storage)
  const remove = Array.isArray(keys) ? keys : [keys]
  for (const k of remove) next.delete(k)
  saveBankTestFailed(next, storage)
  return next
}

/** A correct test answer may mark 学过 only if the word is not in the persisted failed set. */
export function canMarkLearnedFromTest(
  key: BankLearnedKey,
  failed: ReadonlySet<BankLearnedKey>,
): boolean {
  return !failed.has(key)
}

/** Learning passes completed → this batch gets a clean slate for the tests. */
export function clearTestFailedForWords(
  words: { key: BankLearnedKey }[],
  storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage,
): Set<BankLearnedKey> {
  return removeBankTestFailed(
    words.map((w) => w.key),
    storage,
  )
}

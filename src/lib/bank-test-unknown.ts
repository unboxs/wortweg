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

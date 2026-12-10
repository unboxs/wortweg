import type { BankWordRef } from './bank-vocab-round'

export interface BankLetterGapStep {
  kind: 'letter-gap'
  word: BankWordRef
  /** Prompt shown to the learner; never the full German spelling alone as the answer leakage. */
  display: string
  /** Only the missing letter (single char) OR the missing whole word for phrases. */
  answer: string
  /** Chinese meaning hint */
  hint: string
  /** Full German text for TTS when the prompt appears */
  speakText: string
  /** 0-based index of the hidden letter (token mode) or hidden word (phrase mode) */
  gapIndex: number
  mode: 'letter' | 'word'
}

/**
 * True when the trimmed German text contains whitespace, i.e. it is a
 * multi-word phrase rather than a single token.
 */
export function isPhraseGerman(german: string): boolean {
  return /\s/.test(german.trim())
}

function buildLetterStepsForToken(
  word: BankWordRef,
  token: string,
  speakText: string,
): BankLetterGapStep[] {
  const chars = Array.from(token)
  const steps: BankLetterGapStep[] = []
  for (let i = 0; i < chars.length; i++) {
    const display = [...chars.slice(0, i), '_', ...chars.slice(i + 1)].join('')
    steps.push({
      kind: 'letter-gap',
      word,
      display,
      answer: chars[i]!,
      hint: word.zh,
      speakText,
      gapIndex: i,
      mode: 'letter',
    })
  }
  return steps
}

function buildWordStepsForPhrase(
  word: BankWordRef,
  tokens: string[],
  speakText: string,
): BankLetterGapStep[] {
  const steps: BankLetterGapStep[] = []
  for (let i = 0; i < tokens.length; i++) {
    const display = tokens
      .map((token, index) => (index === i ? '____' : token))
      .join(' ')
    steps.push({
      kind: 'letter-gap',
      word,
      display,
      answer: tokens[i]!,
      hint: word.zh,
      speakText,
      gapIndex: i,
      mode: 'word',
    })
  }
  return steps
}

/**
 * Build ordered reinforcement gap steps for still-unknown words after
 * learning passes.
 *
 * Pure builder: input order is preserved, no shuffling, no deduplication,
 * and no 已学过 writes.
 */
export function buildLetterGapSteps(words: BankWordRef[]): BankLetterGapStep[] {
  const steps: BankLetterGapStep[] = []
  for (const word of words) {
    const speakText = word.german.trim()
    if (!speakText) continue
    if (isPhraseGerman(speakText)) {
      const tokens = speakText.split(/\s+/)
      steps.push(...buildWordStepsForPhrase(word, tokens, speakText))
    } else {
      steps.push(...buildLetterStepsForToken(word, speakText, speakText))
    }
  }
  return steps
}

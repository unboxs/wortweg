export function mcWrongHint(correct: string, chosen?: string | null): string {
  let msg = `不对。正确答案是「${correct}」。`
  if (chosen && chosen !== correct) msg += `你选的是「${chosen}」。`
  return msg
}

const ARTICLE_ZH: Record<string, string> = {
  der: '阳性 der',
  die: '阴性 die',
  das: '中性 das',
}

export function articleWrongHint(
  correct: string,
  bareWord: string,
  chosen?: string | null,
): string {
  const label = ARTICLE_ZH[correct] ?? correct
  let msg = `不对。「${bareWord}」是${label}名词，应选「${correct}」。`
  if (chosen && chosen !== correct) msg += `你选的是「${chosen}」。`
  return msg
}

function levenshtein(a: string, b: string): number {
  const m = a.length
  const n = b.length
  const dp = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0))
  for (let i = 0; i <= m; i++) dp[i][0] = i
  for (let j = 0; j <= n; j++) dp[0][j] = j
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost)
    }
  }
  return dp[m][n]
}

/** Case-sensitive scoring stays; hints explain case-only / one-typo misses. */
export function writeWrongHint(answer: string, typed?: string | null): string {
  const a = answer
  const t = (typed ?? '').trim()
  if (!t) return `不对。正确写法是「${a}」。`

  if (t === a) return `不对。正确写法是「${a}」。你写的是「${t}」。`

  const caseOnly = t.toLocaleLowerCase('de-DE') === a.toLocaleLowerCase('de-DE')
  if (caseOnly) {
    if (a === 'Sie' && t === 'sie') {
      return `大小写不对。正确写法是「Sie」。你写的是「sie」。这是对人的尊称，要大写。`
    }
    let msg = `大小写不对。正确写法是「${a}」。你写的是「${t}」。`
    const singleWord = !/\s/.test(a)
    const answerCapital = a[0] && a[0] === a[0].toLocaleUpperCase('de-DE') && a[0] !== a[0].toLocaleLowerCase('de-DE')
    const typedLowerFirst =
      t[0] && t[0] === t[0].toLocaleLowerCase('de-DE') && t[0] !== t[0].toLocaleUpperCase('de-DE')
    if (singleWord && answerCapital && typedLowerFirst && a !== 'Sie') {
      msg += `德语名词要大写。`
    }
    return msg
  }

  if (levenshtein(t, a) === 1) {
    return `差一个字母。正确写法是「${a}」。你写的是「${t}」。`
  }

  return `不对。正确写法是「${a}」。你写的是「${t}」。`
}

export function tilesWrongHint(answer: string): string {
  return `不对。正确的句子是「${answer}」。`
}

export function listenQuizWrongExtra(): string {
  return '可以再听一遍原文。'
}

export const WRONG_ERROR_BOOK = '已记入错题本，稍后会再练'
export const WRONG_ERROR_BOOK_SHORT = '已记入错题本'

/** Prefer color-only correct feedback; keep constant only if tests import it. */
export const CORRECT_FEEDBACK = ''

export function courseWrongHaptic(): void {
  try {
    const nav = typeof navigator !== 'undefined' ? navigator : null
    if (!nav || typeof nav.vibrate !== 'function') return
    nav.vibrate([40, 40, 80])
  } catch {
    /* ignore */
  }
}

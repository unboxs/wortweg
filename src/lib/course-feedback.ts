export function mcWrongHint(correct: string, chosen?: string | null): string {
  let msg = `不对。正确答案是「${correct}」。`
  if (chosen && chosen !== correct) msg += `你选的是「${chosen}」。`
  return msg
}

export function writeWrongHint(answer: string, typed?: string | null): string {
  let msg = `不对。正确写法是「${answer}」。`
  if (typed && typed.trim()) msg += `你写的是「${typed.trim()}」。`
  return msg
}

export function tilesWrongHint(answer: string): string {
  return `不对。正确的句子是「${answer}」。`
}

export function listenQuizWrongExtra(): string {
  return '可以再听一遍原文。'
}

export const WRONG_ERROR_BOOK = '已记入错题本，稍后会再练'
export const WRONG_ERROR_BOOK_SHORT = '已记入错题本'
export const CORRECT_FEEDBACK = '对了'

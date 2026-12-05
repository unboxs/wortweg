import { expandUmlauts } from './exercises'
import { numberToGerman } from './numbers'

/** 看数写词：大小写不敏感，ae/oe/ue/ss 仍宽松。 */
export function numberWordMatch(typed: string, german: string): boolean {
  const norm = (s: string) =>
    expandUmlauts(s)
      .toLowerCase()
      .replace(/[^0-9a-z ]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
  const answer = norm(typed)
  return answer !== '' && answer === norm(german)
}

export function numberWordMatchForValue(typed: string, value: number): boolean {
  return numberWordMatch(typed, numberToGerman(value))
}

/** 数字训练里空格在输入框聚焦时也重播。 */
export function numberSpaceReplaysWhileTyping(): boolean {
  return true
}

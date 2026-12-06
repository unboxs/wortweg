import type { ListenLine } from '../data/courses/types'

/** Visible lines for the first-listen audio phase. Empty when nothing revealed. */
export function revealedLines<T>(lines: T[], listenLineIdx: number | undefined | null): T[] {
  if (listenLineIdx == null || listenLineIdx < 0) return []
  return lines.slice(0, Math.min(listenLineIdx + 1, lines.length))
}

export function canGoToQuiz(input: {
  revealedIdx: number
  lineCount: number
  lastPlayAttempted: boolean
}): boolean {
  if (input.lineCount <= 0) return false
  if (input.revealedIdx < input.lineCount - 1) return false
  return input.lastPlayAttempted
}

export type ListenAudioCta = '开始听' | '继续' | '完成，继续'

/** Primary gold CTA for the sequential audio phase. */
export function nextAudioCta(revealedIdx: number, lineCount: number): ListenAudioCta {
  if (lineCount <= 0) return '完成，继续'
  if (revealedIdx < 0) return '开始听'
  if (revealedIdx >= lineCount - 1) return '完成，继续'
  return '继续'
}

export type PodcastSide = 'left' | 'right' | 'narrator'

/** Assign bubble side by first-seen named-speaker order. */
export function podcastSide(speakersInOrder: string[], speaker: string | undefined): PodcastSide {
  const name = (speaker ?? '').trim()
  if (!name || name === '旁白') return 'narrator'
  const idx = speakersInOrder.indexOf(name)
  if (idx < 0) return 'left'
  if (idx === 0) return 'left'
  if (idx === 1) return 'right'
  return 'left'
}

export type ListenLayout = 'bubble-left' | 'bubble-right' | 'narrator'

export function layoutForPiece(
  kind: 'story' | 'podcast',
  speaker: string | undefined,
  speakersInOrder: string[] = [],
): ListenLayout {
  void kind
  const name = (speaker ?? '').trim()
  const isNarrator = !name || name === '旁白'
  if (isNarrator) return 'narrator'
  const side = podcastSide(speakersInOrder, name)
  if (side === 'right') return 'bubble-right'
  return 'bubble-left'
}

/** First-seen order of named speakers (excludes 旁白 / empty). */
export function speakersInOrderFromLines(lines: ListenLine[]): string[] {
  const out: string[] = []
  for (const line of lines) {
    const name = (line.speaker ?? '').trim()
    if (!name || name === '旁白') continue
    if (!out.includes(name)) out.push(name)
  }
  return out
}

/** Teach autoplay target for a course card: the headword, never the sentence. */
export function courseTeachAutoplayText(item: { german: string; sentenceDe: string } | undefined | null): string | null {
  if (!item?.german?.trim()) return null
  return item.german
}

import { describe, expect, it } from 'vitest'
import {
  canGoToQuiz,
  courseTeachAutoplayText,
  layoutForPiece,
  nextAudioCta,
  podcastSide,
  revealedLines,
  speakersInOrderFromLines,
} from './course-listen-ui'

describe('course listen UI helpers', () => {
  const lines = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]

  it('revealedLines returns empty until a non-negative idx', () => {
    expect(revealedLines(lines, undefined)).toEqual([])
    expect(revealedLines(lines, null)).toEqual([])
    expect(revealedLines(lines, -1)).toEqual([])
    expect(revealedLines(lines, 0)).toEqual([{ id: 'a' }])
    expect(revealedLines(lines, 1)).toEqual([{ id: 'a' }, { id: 'b' }])
    expect(revealedLines(lines, 9)).toEqual(lines)
  })

  it('nextAudioCta progresses 开始听 → 继续 → 完成，继续', () => {
    expect(nextAudioCta(-1, 3)).toBe('开始听')
    expect(nextAudioCta(0, 3)).toBe('继续')
    expect(nextAudioCta(1, 3)).toBe('继续')
    expect(nextAudioCta(2, 3)).toBe('完成，继续')
  })

  it('canGoToQuiz requires last line revealed and a play attempt', () => {
    expect(canGoToQuiz({ revealedIdx: 1, lineCount: 3, lastPlayAttempted: true })).toBe(false)
    expect(canGoToQuiz({ revealedIdx: 2, lineCount: 3, lastPlayAttempted: false })).toBe(false)
    expect(canGoToQuiz({ revealedIdx: 2, lineCount: 3, lastPlayAttempted: true })).toBe(true)
  })

  it('podcastSide uses first-seen order; 旁白 is narrator', () => {
    const order = ['Lina', 'Max']
    expect(podcastSide(order, '旁白')).toBe('narrator')
    expect(podcastSide(order, 'Lina')).toBe('left')
    expect(podcastSide(order, 'Max')).toBe('right')
    expect(podcastSide(order, 'Otto')).toBe('left')
  })

  it('layoutForPiece uses chat bubbles for story and podcast', () => {
    expect(layoutForPiece('story', '旁白')).toBe('narrator')
    expect(layoutForPiece('story', 'Anna', ['Anna', 'Ben'])).toBe('bubble-left')
    expect(layoutForPiece('story', 'Ben', ['Anna', 'Ben'])).toBe('bubble-right')
    expect(layoutForPiece('podcast', '旁白')).toBe('narrator')
    expect(layoutForPiece('podcast', 'Lina', ['Lina', 'Max'])).toBe('bubble-left')
    expect(layoutForPiece('podcast', 'Max', ['Lina', 'Max'])).toBe('bubble-right')
  })

  it('speakersInOrderFromLines skips narrator', () => {
    expect(
      speakersInOrderFromLines([
        { id: '1', speaker: '旁白', de: 'x', zh: 'x' },
        { id: '2', speaker: 'Anna', de: 'y', zh: 'y' },
        { id: '3', speaker: 'Ben', de: 'z', zh: 'z' },
        { id: '4', speaker: 'Anna', de: 'w', zh: 'w' },
      ]),
    ).toEqual(['Anna', 'Ben'])
  })

  it('course teach autoplay targets the headword, not the sentence', () => {
    expect(
      courseTeachAutoplayText({
        german: 'Hallo',
        sentenceDe: 'Hallo, Ben! Guten Morgen!',
      }),
    ).toBe('Hallo')
  })
})

import { describe, expect, it } from 'vitest'
import { guidsInDeckOrder, notesInDeckOrder, takeInDeckOrder } from './order'

const notes = [
  { guid: 'b', german: 'B' },
  { guid: 'c', german: 'C' },
  { guid: 'a', german: 'A' },
  { guid: 'z', german: 'Z' },
]

describe('imported deck order', () => {
  it('follows the deck guid list instead of shuffling', () => {
    expect(notesInDeckOrder(notes, ['c', 'a', 'b']).map((note) => note.guid)).toEqual(['c', 'a', 'b', 'z'])
    expect(notesInDeckOrder(notes, ['c', 'a', 'b']).map((note) => note.guid)).toEqual(['c', 'a', 'b', 'z'])
  })

  it('takes the next slice in that order and wraps after the last card', () => {
    expect(takeInDeckOrder(notes, ['c', 'a', 'b'], 2).map((note) => note.guid)).toEqual(['c', 'a'])
    expect(takeInDeckOrder(notes, ['c', 'a', 'b'], 2, 'a').map((note) => note.guid)).toEqual(['b', 'z'])
    expect(takeInDeckOrder(notes, ['c', 'a', 'b'], 2, 'z').map((note) => note.guid)).toEqual(['c', 'a'])
  })

  it('keeps a saved guid list ahead of a scrambled note array', () => {
    expect(guidsInDeckOrder(['c', 'a', 'missing', 'b'], notes)).toEqual(['c', 'a', 'b', 'z'])
  })
})

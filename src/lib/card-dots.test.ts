import { describe, expect, it } from 'vitest'
import { visibleDotWindow } from './card-dots'

describe('visibleDotWindow', () => {
  it('shows every dot when the list fits in the window', () => {
    const w = visibleDotWindow(5, 2, 9)
    expect(w.indices).toEqual([0, 1, 2, 3, 4])
    expect(w.hasLeftEllipsis).toBe(false)
    expect(w.hasRightEllipsis).toBe(false)
  })

  it('windows around the current index for long lists', () => {
    const w = visibleDotWindow(100, 50, 7)
    expect(w.indices).toContain(50)
    expect(w.indices.length).toBe(7)
    expect(w.hasLeftEllipsis).toBe(true)
    expect(w.hasRightEllipsis).toBe(true)
  })

  it('keeps the active dot inside the window near the start', () => {
    const w = visibleDotWindow(100, 1, 7)
    expect(w.indices).toContain(1)
    expect(w.indices[0]).toBe(0)
    expect(w.hasLeftEllipsis).toBe(false)
    expect(w.hasRightEllipsis).toBe(true)
  })

  it('pins to the end without a right ellipsis', () => {
    const w = visibleDotWindow(100, 99, 7)
    expect(w.indices[w.indices.length - 1]).toBe(99)
    expect(w.hasLeftEllipsis).toBe(true)
    expect(w.hasRightEllipsis).toBe(false)
  })

  it('handles empty and single-item lists', () => {
    expect(visibleDotWindow(0, 0, 7).indices).toEqual([])
    expect(visibleDotWindow(1, 0, 7).indices).toEqual([0])
    expect(visibleDotWindow(1, 0, 7).hasLeftEllipsis).toBe(false)
  })

  it('clamps an out-of-range index', () => {
    const w = visibleDotWindow(10, 99, 5)
    expect(w.indices[w.indices.length - 1]).toBe(9)
    expect(w.hasLeftEllipsis).toBe(true)
    expect(w.hasRightEllipsis).toBe(false)
  })

  it('never returns more than maxVisible dots', () => {
    for (let i = 0; i < 40; i += 1) {
      expect(visibleDotWindow(40, i, 11).indices.length).toBeLessThanOrEqual(11)
    }
  })
})

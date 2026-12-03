import { describe, expect, it } from 'vitest'
import {
  copyShellBox,
  copyShellStyle,
  keyboardOpen,
  promptInsideVisualViewport,
} from './copy-viewport'

describe('copy page stays inside the visual viewport', () => {
  it('pins the shell to the visible area when the keyboard scrolls the page up', () => {
    const visual = { offsetTop: 220, offsetLeft: 0, width: 390, height: 380 }
    const box = copyShellBox({ width: 390, height: 800 }, visual)
    expect(box).toEqual({ top: 220, left: 0, width: 390, height: 380 })
    expect(copyShellStyle(box)).toEqual({
      transform: 'translate(0px, 220px)',
      width: '390px',
      height: '380px',
    })
    expect(promptInsideVisualViewport(box, visual.offsetTop, visual.height)).toBe(true)
    const shiftedOff = { top: 0, left: 0, width: 390, height: 800 }
    expect(promptInsideVisualViewport(shiftedOff, visual.offsetTop, visual.height)).toBe(false)
    expect(keyboardOpen(800, visual.height)).toBe(true)
  })

  it('covers the layout viewport when the keyboard is closed', () => {
    const visual = { offsetTop: 0, offsetLeft: 0, width: 1280, height: 800 }
    const box = copyShellBox({ width: 1280, height: 800 }, visual)
    expect(box).toEqual({ top: 0, left: 0, width: 1280, height: 800 })
    expect(promptInsideVisualViewport(box, 0, 800)).toBe(true)
    expect(keyboardOpen(800, 780)).toBe(false)
  })
})

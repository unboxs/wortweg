import { useLayoutEffect, type RefObject } from 'react'
import {
  copyShellBox,
  copyShellStyle,
  keyboardOpen,
  stylesEqual,
  visualSnapshot,
  type CopyShellStyle,
} from '../lib/copy-viewport'

/**
 * 把外壳钉在 visual viewport 上。
 * 键盘弹出时词留在可视区域顶部；只用 top/left 改位置，避免 transform 闪一下。
 */
export function useVisualViewportLock(shellRef: RefObject<HTMLElement | null>, enabled: boolean) {
  useLayoutEffect(() => {
    const shell = shellRef.current
    if (!shell || !enabled) return
    const html = document.documentElement
    const body = document.body
    const prev = {
      htmlOverflow: html.style.overflow,
      bodyOverflow: body.style.overflow,
      bodyPosition: body.style.position,
      bodyWidth: body.style.width,
      bodyTop: body.style.top,
    }
    html.style.overflow = 'hidden'
    body.style.overflow = 'hidden'
    body.style.position = 'fixed'
    body.style.top = '0'
    body.style.width = '100%'

    let last: CopyShellStyle | null = null
    let fullHeight = Math.max(window.innerHeight, 0)

    const apply = () => {
      fullHeight = Math.max(fullHeight, window.innerHeight)
      const box = copyShellBox(
        { width: window.innerWidth, height: window.innerHeight },
        visualSnapshot(window.visualViewport),
      )
      const style = copyShellStyle(box)
      if (!last || !stylesEqual(last, style)) {
        shell.style.top = style.top
        shell.style.left = style.left
        shell.style.width = style.width
        shell.style.height = style.height
        last = style
      }
      const open = box.top > 0 || keyboardOpen(fullHeight, box.height)
      shell.classList.toggle('is-keyboard', open)
      if (window.scrollX !== 0 || window.scrollY !== 0) window.scrollTo(0, 0)
    }

    apply()
    const vv = window.visualViewport
    vv?.addEventListener('resize', apply)
    vv?.addEventListener('scroll', apply)
    window.addEventListener('resize', apply)
    window.addEventListener('scroll', apply, { passive: true })

    return () => {
      vv?.removeEventListener('resize', apply)
      vv?.removeEventListener('scroll', apply)
      window.removeEventListener('resize', apply)
      window.removeEventListener('scroll', apply)
      html.style.overflow = prev.htmlOverflow
      body.style.overflow = prev.bodyOverflow
      body.style.position = prev.bodyPosition
      body.style.width = prev.bodyWidth
      body.style.top = prev.bodyTop
      shell.style.top = ''
      shell.style.left = ''
      shell.style.width = ''
      shell.style.height = ''
      shell.classList.remove('is-keyboard')
    }
  }, [enabled, shellRef])
}

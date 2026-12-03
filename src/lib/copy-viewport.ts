/**
 * 抄写页跟住手机的可视区域。
 * 键盘弹出时浏览器会把整页往上滚，词会被顶出屏幕。
 * 外壳改跟 visual viewport：词钉在这块区域的顶部，就不会跑到可视区域上面。
 */

export interface ViewportSnapshot {
  offsetTop: number
  offsetLeft: number
  width: number
  height: number
}

export interface CopyShellBox {
  top: number
  left: number
  width: number
  height: number
}

export function copyShellBox(layout: { width: number; height: number }, visual: ViewportSnapshot | null): CopyShellBox {
  if (!visual || visual.width <= 0 || visual.height <= 0) {
    return { top: 0, left: 0, width: Math.max(0, layout.width), height: Math.max(0, layout.height) }
  }
  return {
    top: visual.offsetTop,
    left: visual.offsetLeft,
    width: visual.width,
    height: visual.height,
  }
}

/** 键盘明显占掉一块高度。桌面没有这块差值时不改成「键盘布局」。 */
export function keyboardOpen(layoutHeight: number, visualHeight: number): boolean {
  return layoutHeight - visualHeight > 80
}

/**
 * 词放在外壳顶部。外壳顶部必须落在可视区域里，词才不会在屏幕上方。
 */
export function promptInsideVisualViewport(box: CopyShellBox, visualTop: number, visualHeight: number): boolean {
  const visibleBottom = visualTop + visualHeight
  return box.top >= visualTop - 0.5 && box.top < visibleBottom
}

export function copyShellStyle(box: CopyShellBox): { transform: string; width: string; height: string } {
  return {
    transform: `translate(${box.left}px, ${box.top}px)`,
    width: `${box.width}px`,
    height: `${box.height}px`,
  }
}

/**
 * 抄写页跟住手机的可视区域。
 * 键盘弹出时浏览器会把整页往上滚，词会被顶出屏幕。
 * 外壳改跟 visual viewport：词钉在这块区域的顶部，就不会跑到可视区域上面。
 * 定位只用 top/left/width/height，不用 transform，减少聚焦时闪动。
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

export type CopyShellStyle = {
  top: string
  left: string
  width: string
  height: string
}

/** 可视区域快照；缺失或宽高非正时返回 null。 */
export function visualSnapshot(
  vv: { offsetTop: number; offsetLeft: number; width: number; height: number } | null | undefined,
): ViewportSnapshot | null {
  if (!vv || vv.width <= 0 || vv.height <= 0) return null
  return { offsetTop: vv.offsetTop, offsetLeft: vv.offsetLeft, width: vv.width, height: vv.height }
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

/** 用 top/left 钉住外壳，避免 transform 在键盘弹出时闪一下。 */
export function copyShellStyle(box: CopyShellBox): CopyShellStyle {
  return {
    top: `${Math.round(box.top)}px`,
    left: `${Math.round(box.left)}px`,
    width: `${Math.round(box.width)}px`,
    height: `${Math.round(box.height)}px`,
  }
}

/** 值没变就不写 DOM，少一次重绘。 */
export function stylesEqual(a: CopyShellStyle, b: CopyShellStyle): boolean {
  return a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height
}

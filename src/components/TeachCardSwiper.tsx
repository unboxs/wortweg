import { useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { isShadowDialogOpen } from '../lib/shadow-session'
import { dragTranslateX, swipeAxis, swipeIntent, type SwipeAxis } from '../lib/card-swipe'
import { visibleDotWindow } from '../lib/card-dots'

interface TeachCardSwiperProps {
  isFirst: boolean
  isLast: boolean
  onPrev: () => void
  /** 下一张；末卡时由父级走 advance(false)（含 setFinished） */
  onNext: () => void
  children: ReactNode
  /** 当前词下标，用于底部分页圆点 */
  index?: number
  /** 词表总数，用于底部分页圆点 */
  count?: number
}

/**
 * 教学卡翻卡容器：一屏一卡，左右拖动/轻扫翻页。
 * 手机用手指、桌面用鼠标按住拖，同一套 pointer 逻辑；键盘 ← / → 仍由 Study 处理。
 * touch-action: pan-y 让竖向滚动（长释义/例句/Anki 文本在扑克牌内滚动）照常交给浏览器，
 * 只有横向锁定后才接管，避免和牌内竖向滚动打架。
 * 底部渲染分页圆点（窗口化，长词表也保持一行），替代旧的 n / total。
 */
export default function TeachCardSwiper({
  isFirst,
  isLast,
  onPrev,
  onNext,
  children,
  index = 0,
  count = 0,
}: TeachCardSwiperProps) {
  const stageRef = useRef<HTMLDivElement>(null)
  const start = useRef<{ x: number; y: number; t: number } | null>(null)
  const axis = useRef<SwipeAxis>(null)
  const [dx, setDx] = useState(0)
  const [dragging, setDragging] = useState(false)

  const reset = () => {
    start.current = null
    axis.current = null
    setDx(0)
    setDragging(false)
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (isShadowDialogOpen()) return
    // 跟读弹层打开时不翻卡；鼠标只认左键
    if (e.pointerType === 'mouse' && e.button !== 0) return
    start.current = { x: e.clientX, y: e.clientY, t: e.timeStamp }
    axis.current = null
  }

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const s = start.current
    if (!s) return
    const ddx = e.clientX - s.x
    const ddy = e.clientY - s.y
    if (!axis.current) {
      const a = swipeAxis(ddx, ddy)
      if (!a) return
      axis.current = a
      if (a === 'horizontal') {
        setDragging(true)
        try {
          stageRef.current?.setPointerCapture(e.pointerId)
        } catch {
          /* 某些浏览器在指针已释放时会抛错，忽略 */
        }
      }
    }
    if (axis.current === 'horizontal') setDx(dragTranslateX(ddx, isFirst))
  }

  const settle = (e: PointerEvent<HTMLDivElement>) => {
    const s = start.current
    if (!s) return
    const ddx = e.clientX - s.x
    const elapsed = Math.max(1, e.timeStamp - s.t)
    const intent = swipeIntent({
      dx: ddx,
      vx: ddx / elapsed,
      axis: axis.current,
      isFirst,
      isLast,
    })
    reset()
    if (intent === 'prev') onPrev()
    else if (intent === 'next' || intent === 'finish') onNext()
    // stay / resist：dx 已归零，卡片弹回原位
  }

  const dots = count > 1 ? visibleDotWindow(count, index, 11) : null

  return (
    <div
      ref={stageRef}
      className={`teach-swiper ${dragging ? 'is-dragging' : ''}`}
      role="group"
      aria-label={count > 0 ? `第 ${index + 1} 张，共 ${count} 张` : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={settle}
      onPointerCancel={reset}
    >
      <div
        className={`teach-swiper-card ${dragging ? '' : 'teach-swiper-snap'}`}
        style={{ transform: `translateX(${dx}px)` }}
      >
        {children}
      </div>
      {dots && (
        <div className="teach-dots" aria-hidden="true">
          {dots.hasLeftEllipsis && <span className="teach-dot-ellipsis">…</span>}
          {dots.indices.map((i) => (
            <span key={i} className={`teach-dot${i === index ? ' is-active' : ''}`} />
          ))}
          {dots.hasRightEllipsis && <span className="teach-dot-ellipsis">…</span>}
        </div>
      )}
    </div>
  )
}

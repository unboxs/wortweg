import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { isShadowDialogOpen } from '../lib/shadow-session'
import { dragTranslateX, swipeAxis, swipeIntent } from '../lib/card-swipe'
import { teachLastCardFinishAction, teachSwipeAction } from '../lib/teach-autoplay'
import { primeDeckAudio } from '../lib/apkg/playback'
import { unlockMobileSpeech } from '../lib/tts'

interface TeachCardSwiperProps<T> {
  items: T[]
  /** 当前词下标；键盘翻页时由父级更新，这里同步显示并回调 onSettled */
  index: number
  /** 滑到某一张（把新的下标传给父级，避免连翻时只 +1 落后） */
  onIndexChange: (index: number) => void
  /** 已在末卡再向前滑，父级走结束会话 */
  onFinish: () => void
  /** 滑动停稳后把当前可见下标交给父级，补读被中途丢掉的自动朗读 */
  onSettled?: (index: number) => void
  getKey: (item: T, index: number) => string
  renderItem: (item: T, index: number) => ReactNode
}

/**
 * 教学卡翻卡：不依赖 swiper，用普通 pointer 事件做横向拖动。
 * 只渲染当前卡及左右各一张，拖动时对当前卡做 translateX 跟手，
 * 松手后按 swipeIntent 决定 prev / next / finish / stay。
 * 竖向滚动交给牌面；跟读弹层打开时不翻卡。
 * 不循环：首卡橡皮筋回弹，末卡再向前滑则结束本次学习。
 */
export default function TeachCardSwiper<T>({
  items,
  index,
  onIndexChange,
  onFinish,
  onSettled,
  getKey,
  renderItem,
}: TeachCardSwiperProps<T>) {
  const indexRef = useRef(index)
  indexRef.current = index
  const skipSettleOnce = useRef(true)

  const dragRef = useRef<{
    x: number
    y: number
    t: number
    active: boolean
    axis: 'horizontal' | 'vertical' | null
  } | null>(null)

  const [shownIndex, setShownIndex] = useState(index)
  const [dragX, setDragX] = useState(0)
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    setShownIndex(index)
    setDragX(0)
    if (skipSettleOnce.current) {
      skipSettleOnce.current = false
      return
    }
    const id = requestAnimationFrame(() => onSettled?.(index))
    return () => cancelAnimationFrame(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index])

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (isShadowDialogOpen()) return
    if (e.button !== 0 && e.pointerType === 'mouse') return
    primeDeckAudio()
    unlockMobileSpeech()
    dragRef.current = {
      x: e.clientX,
      y: e.clientY,
      t: performance.now(),
      active: true,
      axis: null,
    }
    setDragging(true)
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      /* ignore */
    }
  }

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current
    if (!d?.active) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (d.axis == null) {
      const axis = swipeAxis(dx, dy)
      if (axis == null) return
      d.axis = axis
      if (axis === 'vertical') {
        // 交给牌面竖向滚动，结束本次横向手势
        dragRef.current = null
        setDragging(false)
        setDragX(0)
        return
      }
    }
    if (d.axis !== 'horizontal') return
    const cur = indexRef.current
    setDragX(dragTranslateX(dx, cur <= 0))
  }

  const endDrag = (clientX: number) => {
    const d = dragRef.current
    dragRef.current = null
    setDragging(false)
    if (!d?.active) return
    d.active = false

    const dx = clientX - d.x
    const elapsed = Math.max(1, performance.now() - d.t)
    const cur = indexRef.current
    const isLast = cur >= items.length - 1
    const isFirst = cur <= 0
    const axis = d.axis === 'horizontal' ? 'horizontal' : swipeAxis(dx, 0)

    const intent = swipeIntent({
      dx: dragTranslateX(dx, isFirst) !== dx && dx > 0 ? dx : dx,
      vx: dx / elapsed,
      axis: axis === 'horizontal' ? 'horizontal' : null,
      isFirst,
      isLast,
    })

    setDragX(0)

    if (intent === 'stay' || intent === 'resist') return

    if (isLast && (intent === 'next' || intent === 'finish')) {
      const finish = teachLastCardFinishAction(true, true)
      if (finish.type === 'finish') {
        onFinish()
        return
      }
    }

    const delta = intent === 'next' || intent === 'finish' ? 1 : intent === 'prev' ? -1 : 0
    if (delta === 0) return
    const target = Math.min(items.length - 1, Math.max(0, cur + delta))
    if (target === cur) return

    const action = teachSwipeAction({ activeIndex: target, currentIndex: cur })
    if (action.type !== 'goto') return
    indexRef.current = action.index
    onIndexChange(action.index)
  }

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    endDrag(e.clientX)
  }

  const handlePointerCancel = () => {
    dragRef.current = null
    setDragging(false)
    setDragX(0)
  }

  const nearby: number[] = []
  for (let i = shownIndex - 1; i <= shownIndex + 1; i++) {
    if (i >= 0 && i < items.length) nearby.push(i)
  }

  return (
    <div
      className="teach-swiper"
      role="group"
      aria-label={items.length > 0 ? `第 ${index + 1} 张，共 ${items.length} 张` : undefined}
    >
      <div
        className={`teach-swiper-viewport${dragging ? ' teach-swiper-viewport--dragging' : ''}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
      >
        {nearby.map((i) => {
          const isActive = i === shownIndex
          let transform = 'translateX(100%)'
          let zIndex = 1
          if (isActive) {
            transform = `translateX(${dragX}px)`
            zIndex = 2
          } else if (i === shownIndex - 1) {
            transform = 'translateX(-100%)'
          }
          return (
            <div
              key={getKey(items[i], i)}
              className={`teach-swiper-slide${isActive ? ' teach-swiper-slide--active' : ''}`}
              style={{ transform, zIndex }}
              aria-hidden={!isActive}
            >
              {renderItem(items[i], i)}
            </div>
          )
        })}
      </div>
    </div>
  )
}

import { useEffect, useRef, type ReactNode } from 'react'
import { EffectCards } from 'swiper/modules'
import { Swiper, SwiperSlide } from 'swiper/react'
import type { Swiper as SwiperType } from 'swiper'
import 'swiper/css'
import 'swiper/css/effect-cards'
import { isShadowDialogOpen } from '../lib/shadow-session'
import { swipeIntent } from '../lib/card-swipe'
import { teachLastCardFinishAction, teachSwipeAction } from '../lib/teach-autoplay'
import { primeDeckAudio } from '../lib/apkg/playback'
import { unlockMobileSpeech } from '../lib/tts'

interface TeachCardSwiperProps<T> {
  items: T[]
  /** 当前词下标；键盘翻页时由父级更新，这里用 slideTo 带动画跟上 */
  index: number
  /** 滑到某一张（把 Swiper 的 activeIndex 传给父级，避免连翻时只 +1 落后） */
  onIndexChange: (index: number) => void
  /** 已在末卡再向前滑，父级走结束会话 */
  onFinish: () => void
  /** 滑动停稳后把当前可见下标交给父级，补读被中途丢掉的自动朗读 */
  onSettled?: (index: number) => void
  getKey: (item: T, index: number) => string
  renderItem: (item: T, index: number) => ReactNode
}

/**
 * 教学卡翻卡：用 Swiper 的 cards 效果做有透视的 3D 叠牌，
 * 手指/鼠标拖动过程跟手，松手后吸附；键盘 ← / → 仍由 Study 处理。
 * 竖向滚动交给牌面，跟读弹层打开时不翻卡。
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
  const swiperRef = useRef<SwiperType | null>(null)
  const indexRef = useRef(index)
  const touchStart = useRef<{ x: number; t: number } | null>(null)
  indexRef.current = index

  useEffect(() => {
    const s = swiperRef.current
    if (!s || s.destroyed || s.activeIndex === index) return
    // 键盘翻页：用 slideTo 播放同一套 3D 动画。不要设「禁止通知」标志，
    // 否则若 transitionEnd 没来，下一次手指滑会被吞掉且不朗读。
    s.slideTo(index)
  }, [index])

  return (
    <div
      className="teach-swiper"
      role="group"
      aria-label={items.length > 0 ? `第 ${index + 1} 张，共 ${items.length} 张` : undefined}
    >
      <Swiper
        modules={[EffectCards]}
        effect="cards"
        // t152：加大每张后排牌的偏移和旋转，让叠牌/收牌更明显（牌面已缩小，偏移才看得出来）。
        cardsEffect={{ perSlideRotate: 4, perSlideOffset: 12, rotate: true, slideShadows: true }}
        loop={false}
        resistance
        resistanceRatio={0.85}
        simulateTouch
        grabCursor
        speed={460}
        initialSlide={index}
        threshold={12}
        touchAngle={35}
        touchStartPreventDefault={false}
        onSwiper={(s) => {
          swiperRef.current = s
        }}
        onTouchStart={(s) => {
          s.allowTouchMove = !isShadowDialogOpen()
          if (!s.allowTouchMove) {
            touchStart.current = null
            return
          }
          primeDeckAudio()
          unlockMobileSpeech()
          touchStart.current = { x: s.touches.currentX, t: performance.now() }
        }}
        onTouchEnd={(s) => {
          const start = touchStart.current
          touchStart.current = null
          if (!start || isShadowDialogOpen() || !s.isEnd) return
          const dx = s.touches.currentX - start.x
          const elapsed = Math.max(1, performance.now() - start.t)
          const intent = swipeIntent({
            dx,
            vx: dx / elapsed,
            axis: 'horizontal',
            isFirst: false,
            isLast: true,
          })
          const action = teachLastCardFinishAction(true, intent === 'next' || intent === 'finish')
          if (action.type === 'finish') onFinish()
        }}
        onSlideChange={(s) => {
          const action = teachSwipeAction({
            activeIndex: s.activeIndex,
            currentIndex: indexRef.current,
          })
          if (action.type !== 'goto') return
          indexRef.current = action.index
          onIndexChange(action.index)
        }}
        onSlideChangeTransitionEnd={(s) => {
          onSettled?.(s.activeIndex)
        }}
      >
        {items.map((item, i) => (
          <SwiperSlide key={getKey(item, i)} className="teach-swiper-slide">
            {renderItem(item, i)}
          </SwiperSlide>
        ))}
      </Swiper>
    </div>
  )
}

import { describe, expect, it } from 'vitest'
import {
  SWIPE_DISTANCE_PX,
  SWIPE_LOCK_PX,
  SWIPE_VELOCITY_PX_PER_MS,
  dragTranslateX,
  swipeAxis,
  swipeIntent,
} from './card-swipe'

describe('swipeAxis', () => {
  it('微小移动不锁定方向', () => {
    expect(swipeAxis(0, 0)).toBeNull()
    expect(swipeAxis(SWIPE_LOCK_PX - 1, 0)).toBeNull()
    expect(swipeAxis(0, SWIPE_LOCK_PX - 1)).toBeNull()
  })

  it('超过锁定阈值后按主方向锁定', () => {
    expect(swipeAxis(40, 2)).toBe('horizontal')
    expect(swipeAxis(2, 40)).toBe('vertical')
  })
})

describe('swipeIntent', () => {
  const base = { vx: 0, axis: 'horizontal' as const, isFirst: false, isLast: false }

  it('非水平轴一律 stay', () => {
    expect(swipeIntent({ ...base, dx: 200, axis: 'vertical' })).toBe('stay')
    expect(swipeIntent({ ...base, dx: 200, axis: null })).toBe('stay')
  })

  it('不够远也不够快则 stay', () => {
    expect(swipeIntent({ ...base, dx: SWIPE_DISTANCE_PX - 1 })).toBe('stay')
    expect(swipeIntent({ ...base, dx: 0, vx: SWIPE_VELOCITY_PX_PER_MS - 0.01 })).toBe('stay')
  })

  it('够远即可翻卡，无论速度', () => {
    expect(swipeIntent({ ...base, dx: -SWIPE_DISTANCE_PX })).toBe('next')
    expect(swipeIntent({ ...base, dx: SWIPE_DISTANCE_PX })).toBe('prev')
  })

  it('够快也可翻卡，无论距离', () => {
    expect(swipeIntent({ ...base, dx: -10, vx: -SWIPE_VELOCITY_PX_PER_MS * 2 })).toBe('next')
    expect(swipeIntent({ ...base, dx: 10, vx: SWIPE_VELOCITY_PX_PER_MS * 2 })).toBe('prev')
  })

  it('位移为 0 时按速度方向判定', () => {
    expect(swipeIntent({ ...base, dx: 0, vx: SWIPE_VELOCITY_PX_PER_MS * 2 })).toBe('prev')
    expect(swipeIntent({ ...base, dx: 0, vx: -SWIPE_VELOCITY_PX_PER_MS * 2 })).toBe('next')
    expect(swipeIntent({ ...base, dx: 0, vx: SWIPE_VELOCITY_PX_PER_MS * 2, isFirst: true })).toBe('resist')
    expect(swipeIntent({ ...base, dx: 0, vx: -SWIPE_VELOCITY_PX_PER_MS * 2, isLast: true })).toBe('finish')
  })

  it('首卡往右是阻力，不回绕', () => {
    expect(swipeIntent({ ...base, dx: SWIPE_DISTANCE_PX, isFirst: true })).toBe('resist')
  })

  it('末卡往左是 finish，不回绕', () => {
    expect(swipeIntent({ ...base, dx: -SWIPE_DISTANCE_PX, isLast: true })).toBe('finish')
  })

  it('末卡往右仍可 prev', () => {
    expect(swipeIntent({ ...base, dx: SWIPE_DISTANCE_PX, isLast: true })).toBe('prev')
  })
})

describe('dragTranslateX', () => {
  it('首卡往右橡皮筋阻力', () => {
    expect(dragTranslateX(100, true)).toBeCloseTo(32)
  })

  it('首卡往左不阻力', () => {
    expect(dragTranslateX(-100, true)).toBe(-100)
  })

  it('非首卡不阻力', () => {
    expect(dragTranslateX(100, false)).toBe(100)
    expect(dragTranslateX(-100, false)).toBe(-100)
  })
})

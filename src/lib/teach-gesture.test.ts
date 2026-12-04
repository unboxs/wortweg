import { describe, expect, it, vi } from 'vitest'
import {
  mayRunDuringTeachSwipe,
  scheduleTeachIdleWork,
  shouldPrefetchTeachAudioAt,
  shouldRenderTeachCardMedia,
  shouldStartTeachAutoplayAt,
  teachCardRenderWindow,
} from './teach-gesture'

describe('teach swipe work must stay off the gesture thread', () => {
  it('预取、自动朗读、IndexedDB 不能在拖动或 slideChange 里跑', () => {
    expect(mayRunDuringTeachSwipe('prefetch')).toBe(false)
    expect(mayRunDuringTeachSwipe('autoplay')).toBe(false)
    expect(mayRunDuringTeachSwipe('idb')).toBe(false)
    expect(mayRunDuringTeachSwipe('object-url')).toBe(false)
    expect(shouldStartTeachAutoplayAt('slide-change')).toBe(false)
    expect(shouldStartTeachAutoplayAt('touch-start')).toBe(false)
    expect(shouldPrefetchTeachAudioAt('slide-change')).toBe(false)
  })

  it('停稳或空闲后才自动朗读和预取；手势里只允许预热、停掉上一段、改下标', () => {
    expect(shouldStartTeachAutoplayAt('settled')).toBe(true)
    expect(shouldPrefetchTeachAudioAt('idle')).toBe(true)
    expect(mayRunDuringTeachSwipe('prime')).toBe(true)
    expect(mayRunDuringTeachSwipe('unlock')).toBe(true)
    expect(mayRunDuringTeachSwipe('stop-audio')).toBe(true)
    expect(mayRunDuringTeachSwipe('set-index')).toBe(true)
  })

  it('牌面媒体只渲染当前卡附近，减轻 3D 叠牌时的重绘', () => {
    expect(teachCardRenderWindow(0, 20, 2)).toEqual({ from: 0, to: 2 })
    expect(teachCardRenderWindow(10, 20, 2)).toEqual({ from: 8, to: 12 })
    expect(teachCardRenderWindow(19, 20, 2)).toEqual({ from: 17, to: 19 })
    expect(shouldRenderTeachCardMedia(10, 10)).toBe(true)
    expect(shouldRenderTeachCardMedia(12, 10)).toBe(true)
    expect(shouldRenderTeachCardMedia(13, 10)).toBe(false)
  })

  it('scheduleTeachIdleWork 不在当前调用栈里执行任务', () => {
    const run = vi.fn()
    const scheduled = scheduleTeachIdleWork(run)
    expect(run).not.toHaveBeenCalled()
    expect(['idle', 'timeout']).toContain(scheduled.method)
  })
})

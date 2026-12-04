import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearPlayingExample,
  isPlayingExample,
  playingExample,
  setPlayingExample,
  subscribePlayingExample,
} from './example-playback'

describe('example-playback', () => {
  beforeEach(() => {
    clearPlayingExample()
  })

  it('初始为空', () => {
    expect(playingExample()).toBeNull()
  })

  it('设置后可读取，trim 归一', () => {
    setPlayingExample({ deckId: ' a1 ', audioName: ' b1.mp3 ' })
    expect(playingExample()).toEqual({ deckId: 'a1', audioName: 'b1.mp3' })
  })

  it('deckId 或 audioName 为空视为 null', () => {
    setPlayingExample({ deckId: '  ', audioName: 'b.mp3' })
    expect(playingExample()).toBeNull()
    setPlayingExample({ deckId: 'a', audioName: '' })
    expect(playingExample()).toBeNull()
  })

  it('setPlayingExample(null) 清空', () => {
    setPlayingExample({ deckId: 'a', audioName: 'a.mp3' })
    setPlayingExample(null)
    expect(playingExample()).toBeNull()
  })

  it('相同项不通知，变化才通知', () => {
    const fn = vi.fn()
    const off = subscribePlayingExample(fn)
    setPlayingExample({ deckId: 'a', audioName: 'a.mp3' })
    expect(fn).toHaveBeenCalledTimes(1)
    setPlayingExample({ deckId: 'a', audioName: 'a.mp3' })
    expect(fn).toHaveBeenCalledTimes(1)
    setPlayingExample({ deckId: 'a', audioName: 'b.mp3' })
    expect(fn).toHaveBeenCalledTimes(2)
    clearPlayingExample()
    expect(fn).toHaveBeenCalledTimes(3)
    clearPlayingExample()
    expect(fn).toHaveBeenCalledTimes(3)
    off()
  })

  it('isPlayingExample 匹配当前项', () => {
    setPlayingExample({ deckId: 'a', audioName: 'a.mp3' })
    expect(isPlayingExample('a', 'a.mp3')).toBe(true)
    expect(isPlayingExample('a', 'b.mp3')).toBe(false)
    expect(isPlayingExample('b', 'a.mp3')).toBe(false)
    expect(isPlayingExample(undefined, 'a.mp3')).toBe(false)
    expect(isPlayingExample('a', undefined)).toBe(false)
  })

  it('退订后不再通知', () => {
    const fn = vi.fn()
    const off = subscribePlayingExample(fn)
    off()
    setPlayingExample({ deckId: 'a', audioName: 'a.mp3' })
    expect(fn).not.toHaveBeenCalled()
  })
})

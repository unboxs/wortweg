import { describe, expect, it } from 'vitest'
import {
  autoplayAfterIndexBurst,
  decideTeachAutoplay,
  resolveIndexAfterRapidSlides,
  teachLastCardFinishAction,
  teachSwipeAction,
} from './teach-autoplay'

const pool = 20

describe('decideTeachAutoplay', () => {
  it('自动朗读开启时，朗读当前可见的那张', () => {
    expect(
      decideTeachAutoplay({ autoSpeak: true, practice: false, finished: false, nextIndex: 3, poolLength: pool }),
    ).toEqual({ speakIndex: 3, stopPrevious: true })
  })

  it('关掉自动朗读则不读，但仍停掉上一张的语音', () => {
    expect(
      decideTeachAutoplay({ autoSpeak: false, practice: false, finished: false, nextIndex: 3, poolLength: pool }),
    ).toEqual({ speakIndex: null, stopPrevious: true })
  })

  it('练习模式不走教学自动朗读', () => {
    expect(
      decideTeachAutoplay({ autoSpeak: true, practice: true, finished: false, nextIndex: 1, poolLength: pool }),
    ).toEqual({ speakIndex: null, stopPrevious: true })
  })

  it('会话结束或越界时不朗读并停掉语音，避免收尾挂住音频', () => {
    expect(
      decideTeachAutoplay({ autoSpeak: true, practice: false, finished: true, nextIndex: 19, poolLength: pool }),
    ).toEqual({ speakIndex: null, stopPrevious: true })
    expect(
      decideTeachAutoplay({ autoSpeak: true, practice: false, finished: false, nextIndex: 20, poolLength: pool }),
    ).toEqual({ speakIndex: null, stopPrevious: true })
  })
})

describe('autoplayAfterIndexBurst', () => {
  it('单次翻到下一张时朗读那一张', () => {
    expect(
      autoplayAfterIndexBurst({
        autoSpeak: true,
        poolLength: pool,
        steps: [{ index: 0 }, { index: 1 }],
      }),
    ).toEqual({ speakIndex: 1, stopPrevious: true })
  })

  it('快速连翻后只朗读最终可见的那张，中间的词被取消', () => {
    const decision = autoplayAfterIndexBurst({
      autoSpeak: true,
      poolLength: pool,
      steps: [{ index: 0 }, { index: 1 }, { index: 2 }, { index: 5 }],
    })
    expect(decision).toEqual({ speakIndex: 5, stopPrevious: true })
    expect(decision.speakIndex).not.toBe(1)
    expect(decision.speakIndex).not.toBe(2)
  })

  it('快速连翻时若已关掉自动朗读，最终那张也不读', () => {
    expect(
      autoplayAfterIndexBurst({
        autoSpeak: false,
        poolLength: pool,
        steps: [{ index: 0 }, { index: 1 }, { index: 4 }],
      }),
    ).toEqual({ speakIndex: null, stopPrevious: true })
  })

  it('末卡再向前结束会话时不朗读并停掉语音', () => {
    expect(
      autoplayAfterIndexBurst({
        autoSpeak: true,
        poolLength: 5,
        steps: [{ index: 4 }, { finished: true, index: 4 }],
      }),
    ).toEqual({ speakIndex: null, stopPrevious: true })
  })
})

describe('resolveIndexAfterRapidSlides', () => {
  it('用显式 activeIndex 跟上连翻，最终停在可见的那张', () => {
    expect(
      resolveIndexAfterRapidSlides({
        startIndex: 0,
        slideActiveIndices: [1, 2, 5],
        mode: 'explicit',
        poolLength: pool,
      }),
    ).toBe(5)
  })

  it('每次只 +1 的旧写法在连翻时会落后，最终对不上可见卡', () => {
    expect(
      resolveIndexAfterRapidSlides({
        startIndex: 0,
        slideActiveIndices: [1, 2, 5],
        mode: 'increment',
        poolLength: pool,
      }),
    ).toBe(3)
  })
})

describe('teachSwipeAction', () => {
  it('把 slideChange 映射到明确的目标下标，而不是 +1/-1', () => {
    expect(teachSwipeAction({ activeIndex: 5, currentIndex: 0, syncingFromParent: false })).toEqual({
      type: 'goto',
      index: 5,
    })
    expect(teachSwipeAction({ activeIndex: 2, currentIndex: 5, syncingFromParent: false })).toEqual({
      type: 'goto',
      index: 2,
    })
  })

  it('父级 slideTo 同步中或下标未变时不重复通知', () => {
    expect(teachSwipeAction({ activeIndex: 3, currentIndex: 2, syncingFromParent: true })).toEqual({ type: 'stay' })
    expect(teachSwipeAction({ activeIndex: 2, currentIndex: 2, syncingFromParent: false })).toEqual({ type: 'stay' })
  })

  it('末卡再向前滑则结束会话', () => {
    expect(teachLastCardFinishAction(true, true)).toEqual({ type: 'finish' })
    expect(teachLastCardFinishAction(true, false)).toEqual({ type: 'stay' })
    expect(teachLastCardFinishAction(false, true)).toEqual({ type: 'stay' })
  })
})

describe('autoplay session log', () => {
  const cards = ['eins', 'zwei', 'drei', 'vier', 'fünf']

  const playBurst = (autoSpeak: boolean, indices: number[], finished = false) => {
    const spoken: string[] = []
    let stops = 0
    for (let i = 0; i < indices.length; i += 1) {
      const last = i === indices.length - 1
      const decision = decideTeachAutoplay({
        autoSpeak,
        practice: false,
        finished: finished && last,
        nextIndex: indices[i],
        poolLength: cards.length,
      })
      if (decision.stopPrevious) stops += 1
      if (decision.speakIndex != null) spoken.push(cards[decision.speakIndex])
    }
    return { spoken, stops }
  }

  it('连翻时每次都先停掉上一张，最终一条记录是最后那张词', () => {
    const { spoken, stops } = playBurst(true, [1, 2, 4])
    expect(stops).toBe(3)
    expect(spoken[spoken.length - 1]).toBe('fünf')
    expect(spoken).toEqual(['zwei', 'drei', 'fünf'])
  })

  it('关掉自动朗读时全程不读，但仍会停掉残留语音', () => {
    const { spoken, stops } = playBurst(false, [1, 2, 4])
    expect(spoken).toEqual([])
    expect(stops).toBe(3)
  })
})

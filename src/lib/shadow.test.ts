import { describe, expect, it } from 'vitest'
import { heardNote, shadowMatch } from './shadow'

describe('shadowMatch', () => {
  it('完全一致时通过', () => {
    expect(shadowMatch('Zug', 'Zug')).toBe(true)
  })

  it('忽略大小写', () => {
    expect(shadowMatch('Zug', 'zug')).toBe(true)
  })

  it('识别文本里包含目标词时通过', () => {
    expect(shadowMatch('Zug', 'der Zug ist spät')).toBe(true)
  })

  it('识别成别的词时不通过', () => {
    expect(shadowMatch('Zug', 'Tuch')).toBe(false)
  })

  it('空识别不通过', () => {
    expect(shadowMatch('Zug', '')).toBe(false)
    expect(shadowMatch('', 'Zug')).toBe(false)
  })

  it('多词词条：关键实词都听到就算通过', () => {
    expect(shadowMatch('der Zug nach Berlin', 'Zug nach Berlin')).toBe(true)
  })

  it('多词词条：漏掉关键实词不通过', () => {
    expect(shadowMatch('der Zug nach Berlin', 'Zug nach Bonn')).toBe(false)
  })
})

describe('heardNote', () => {
  it('按中文格式展示系统听到的文本', () => {
    expect(heardNote('Zug', 'Zug')).toBe('系统听成了：Zug。和这个词比较接近。')
  })

  it('保留识别文本原样，并标明不太像', () => {
    expect(heardNote('Zug', 'Tuch')).toBe('系统听成了：Tuch。听起来还不太像，再听一遍跟着读。')
  })

  it('空识别给出提示', () => {
    expect(heardNote('Zug', '  ')).toBe('没有听到内容。再听一遍跟着读，或点「我读完了」。')
  })
})

import { describe, expect, it } from 'vitest'
import {
  backToCategories,
  enterCategory,
  exampleShadowTargets,
  showHeadlistCategories,
  showHeadlistWords,
} from './headlist-flow'

describe('showHeadlistCategories', () => {
  it('桌面非搜索恒显分类', () => {
    expect(showHeadlistCategories({ isDesktop: true, searching: false, mobileStep: 'categories' })).toBe(true)
    expect(showHeadlistCategories({ isDesktop: true, searching: false, mobileStep: 'words' })).toBe(true)
  })

  it('搜索时隐藏分类（含桌面）', () => {
    expect(showHeadlistCategories({ isDesktop: true, searching: true, mobileStep: 'words' })).toBe(false)
    expect(showHeadlistCategories({ isDesktop: false, searching: true, mobileStep: 'categories' })).toBe(false)
  })

  it('移动端仅分类步显示', () => {
    expect(showHeadlistCategories({ isDesktop: false, searching: false, mobileStep: 'categories' })).toBe(true)
    expect(showHeadlistCategories({ isDesktop: false, searching: false, mobileStep: 'words' })).toBe(false)
  })
})

describe('showHeadlistWords', () => {
  it('桌面恒显词表', () => {
    expect(showHeadlistWords({ isDesktop: true, searching: false, mobileStep: 'categories' })).toBe(true)
    expect(showHeadlistWords({ isDesktop: true, searching: true, mobileStep: 'categories' })).toBe(true)
  })

  it('移动端：词步或搜索时显示', () => {
    expect(showHeadlistWords({ isDesktop: false, searching: false, mobileStep: 'words' })).toBe(true)
    expect(showHeadlistWords({ isDesktop: false, searching: true, mobileStep: 'categories' })).toBe(true)
    expect(showHeadlistWords({ isDesktop: false, searching: false, mobileStep: 'categories' })).toBe(false)
  })
})

describe('步骤切换', () => {
  it('进入分类得到词步，返回得到分类步', () => {
    expect(enterCategory()).toBe('words')
    expect(backToCategories()).toBe('categories')
  })
})

describe('exampleShadowTargets', () => {
  it('优先 examples[].de，去重并保留 audioName', () => {
    expect(
      exampleShadowTargets({
        example: 'Ich warte.',
        examples: [
          { de: 'Der Zug kommt.', audioName: 'zug-1.mp3' },
          { de: '', audioName: 'leer.mp3' },
          { de: 'Der Zug kommt.' },
        ],
      }),
    ).toEqual([{ text: 'Der Zug kommt.', audioName: 'zug-1.mp3' }])
  })

  it('examples 全空时回退 example 字符串', () => {
    expect(exampleShadowTargets({ example: '  Ich warte.  ', examples: [{ de: '   ' }] })).toEqual([
      { text: 'Ich warte.' },
    ])
  })

  it('无任何例句返回空数组，不造句', () => {
    expect(exampleShadowTargets({})).toEqual([])
    expect(exampleShadowTargets({ example: '  ' })).toEqual([])
    expect(exampleShadowTargets({ examples: [] })).toEqual([])
  })
})

import { describe, expect, it } from 'vitest'
import {
  HEADLIST_DOCK_GAP_REM,
  TAB_BAR_CONTENT_REM,
  TAB_BAR_PAGE_GAP_REM,
  headlistDockBottomCss,
  pagePadBottomCss,
  tabBarClearanceCss,
} from './chrome'

describe('底栏布局常量', () => {
  it('内容 3.5rem，页面留白 1rem，坞间隙 0.75rem', () => {
    expect(TAB_BAR_CONTENT_REM).toBe(3.5)
    expect(TAB_BAR_PAGE_GAP_REM).toBe(1)
    expect(HEADLIST_DOCK_GAP_REM).toBe(0.75)
  })
})

describe('CSS 生成', () => {
  it('底栏占位含内容高与安全区', () => {
    expect(tabBarClearanceCss()).toBe('calc(3.5rem + env(safe-area-inset-bottom, 0px))')
  })

  it('页面底部内边距叠加留白', () => {
    expect(pagePadBottomCss()).toBe('calc(3.5rem + 1rem + env(safe-area-inset-bottom, 0px))')
  })

  it('选择坞底部高于底栏内容', () => {
    const css = headlistDockBottomCss()
    expect(css).toBe('calc(3.5rem + 0.75rem + env(safe-area-inset-bottom, 0px))')
    expect(css).toContain('3.5rem')
    expect(css).toContain('safe-area-inset-bottom')
    expect(TAB_BAR_CONTENT_REM + HEADLIST_DOCK_GAP_REM).toBeGreaterThan(TAB_BAR_CONTENT_REM)
  })
})

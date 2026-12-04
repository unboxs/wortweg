// 底栏与 Headlist 选择坞的布局常量
// 历史：底栏曾加高到 4.5rem + 安全区（过高），也试过过矮版本；取中：3.5rem 内容 + 安全区，可点且不臃肿

// 底栏内容最小高度（不含安全区）
export const TAB_BAR_CONTENT_REM = 3.5

// 页面在底栏之上的额外留白
export const TAB_BAR_PAGE_GAP_REM = 1

// 选择坞距底栏的间隙
export const HEADLIST_DOCK_GAP_REM = 0.75

// 学习页底部传输条（常速播放 / 慢速播放 / 跟读）自身的内容高度估算（不含安全区）
// 三个等大的 44px（2.75rem）圆钮 + 上下各 0.45rem 内边距 ≈ 3.65rem，取 3.75rem 留一点余量。
// 翻卡已交给卡面手势与键盘，这一行不再有上一词/下一词，提示文字只在桌面出现。
export const WORD_NAV_TRANSPORT_REM = 3.75

// 底栏总占位
export function tabBarClearanceCss(): string {
  return `calc(${TAB_BAR_CONTENT_REM}rem + env(safe-area-inset-bottom, 0px))`
}

// 页面底部内边距
export function pagePadBottomCss(): string {
  return `calc(${TAB_BAR_CONTENT_REM}rem + ${TAB_BAR_PAGE_GAP_REM}rem + env(safe-area-inset-bottom, 0px))`
}

// 选择坞底部定位（“已选 · 建议 20–25，短列表也可以”保持在底栏之上）
export function headlistDockBottomCss(): string {
  return `calc(${TAB_BAR_CONTENT_REM}rem + ${HEADLIST_DOCK_GAP_REM}rem + env(safe-area-inset-bottom, 0px))`
}

// 学习页传输条底部定位：坐在底栏之上。底栏已经吃掉了安全区，
// 所以这里直接复用底栏占位，传输条自己只用普通内边距，不再叠加一次安全区。
export function wordNavBottomCss(): string {
  return tabBarClearanceCss()
}

// 学习页滚动区的底部留白：传输条 + 底栏 + 安全区，避免卡片内容被挡住
export function wordScrollSpacerCss(): string {
  return `calc(${WORD_NAV_TRANSPORT_REM}rem + ${TAB_BAR_CONTENT_REM}rem + env(safe-area-inset-bottom, 0px))`
}

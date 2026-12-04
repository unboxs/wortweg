// 底栏与 Headlist 选择坞的布局常量
// 历史：底栏曾加高到 4.5rem + 安全区（过高），也试过过矮版本；取中：3.5rem 内容 + 安全区，可点且不臃肿

// 底栏内容最小高度（不含安全区）
export const TAB_BAR_CONTENT_REM = 3.5

// 页面在底栏之上的额外留白
export const TAB_BAR_PAGE_GAP_REM = 1

// 选择坞距底栏的间隙
export const HEADLIST_DOCK_GAP_REM = 0.75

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

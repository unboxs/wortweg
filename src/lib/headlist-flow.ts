// 移动端建 Headlist 的多级流程：先选分类，再选词；桌面双栏
// 搜索全库时直接展示词表，不回到分类步

export type HeadlistStep = 'categories' | 'words'

// 是否显示分类栏：桌面非搜索时恒显；移动端仅分类步且未搜索
export function showHeadlistCategories(args: {
  isDesktop: boolean
  searching: boolean
  mobileStep: HeadlistStep
}): boolean {
  if (args.searching) return false
  if (args.isDesktop) return true
  return args.mobileStep === 'categories'
}

// 是否显示词表：桌面恒显；移动端搜索中或已进入词步
export function showHeadlistWords(args: {
  isDesktop: boolean
  searching: boolean
  mobileStep: HeadlistStep
}): boolean {
  if (args.isDesktop) return true
  return args.searching || args.mobileStep === 'words'
}

// 进入分类 → 词步
export function enterCategory(): 'words' {
  return 'words'
}

// 返回分类步
export function backToCategories(): 'categories' {
  return 'categories'
}

// 跟读例句目标：去重、非空；优先 examples[].de，全空回退 example 字符串；不造句
export function exampleShadowTargets(entry: {
  example?: string
  examples?: { de?: string; audioName?: string }[]
}): Array<{ text: string; audioName?: string }> {
  const out: Array<{ text: string; audioName?: string }> = []
  const seen = new Set<string>()
  const push = (text: string | undefined, audioName?: string): void => {
    const t = (text ?? '').trim()
    if (!t || seen.has(t)) return
    seen.add(t)
    const name = (audioName ?? '').trim()
    out.push(name ? { text: t, audioName: name } : { text: t })
  }
  for (const ex of entry.examples ?? []) push(ex.de, ex.audioName)
  if (out.length === 0) push(entry.example)
  return out
}

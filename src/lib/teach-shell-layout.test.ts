import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
const css = readFileSync(join(root, 'src/index.css'), 'utf8')
const study = readFileSync(join(root, 'src/pages/Study.tsx'), 'utf8')

/** 极简解析：按出现顺序收集选择器对某属性的声明，用特异性决出胜者。 */
function specificity(selector: string): number {
  const s = selector.trim()
  const ids = (s.match(/#/g) ?? []).length
  const classes = (s.match(/\./g) ?? []).length
  const elems = (s.match(/^[a-zA-Z]|[\s>+~][a-zA-Z]/g) ?? []).length
  return ids * 100 + classes * 10 + elems
}

function winningValue(source: string, elementSelectors: string[], prop: string): string | undefined {
  const re = /([^{}]+)\{([^{}]+)\}/g
  let bestSpec = -1
  let bestOrder = -1
  let value: string | undefined
  let order = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(source))) {
    const selectors = m[1].split(',').map((s) => s.trim()).filter(Boolean)
    const decls = m[2]
    const propRe = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;}]+)`, 'i')
    const found = decls.match(propRe)
    if (!found) continue
    for (const sel of selectors) {
      if (!elementSelectors.some((el) => selectorMatches(sel, el))) continue
      const spec = specificity(sel)
      if (spec > bestSpec || (spec === bestSpec && order > bestOrder)) {
        bestSpec = spec
        bestOrder = order
        value = found[1].trim()
      }
    }
    order += 1
  }
  return value
}

/** el 是简化的 "div.teach-capsules > button.teach-capsule" */
function selectorMatches(sel: string, el: string): boolean {
  const s = sel.replace(/\s+/g, ' ').trim()
  if (s === el) return true
  // 子孙 / 子组合
  if (s.includes('>')) {
    const [left, right] = s.split('>').map((x) => x.trim())
    const [parent, child] = el.split('>').map((x) => x.trim())
    if (!parent || !child) return false
    return classMatch(left, parent) && (right === '*' || classMatch(right, child))
  }
  if (s.includes(' ')) {
    const parts = s.split(' ').filter(Boolean)
    const [parent, child] = el.split('>').map((x) => x.trim())
    if (parts.length === 2 && parent && child) {
      return classMatch(parts[0], parent) && classMatch(parts[1], child)
    }
  }
  const [parent, child] = el.split('>').map((x) => x.trim())
  return classMatch(s, child || parent)
}

function classMatch(sel: string, el: string): boolean {
  if (sel === '*' || sel === el) return true
  const selClass = sel.match(/\.([a-zA-Z0-9_-]+)/g)?.map((c) => c.slice(1)) ?? []
  const elClass = el.match(/\.([a-zA-Z0-9_-]+)/g)?.map((c) => c.slice(1)) ?? []
  if (selClass.length === 0) return false
  return selClass.every((c) => elClass.includes(c))
}

function section(source: string, start: string, end?: string): string {
  const i = source.indexOf(start)
  if (i < 0) return ''
  if (!end) return source.slice(i)
  const j = source.indexOf(end, i + start.length)
  return j < 0 ? source.slice(i) : source.slice(i, j)
}

describe('teach capsule layout', () => {
  const el = 'div.teach-capsules > button.teach-capsule'

  it('底栏一次渲染三个胶囊，谁也不能写成 100% 宽去撑满整条', () => {
    const matches = study.match(/className=\{?`?teach-capsule|className="teach-capsule|capsule\s/g) ?? []
    expect(study).toContain('teach-capsules')
    expect(study).toContain('>常速</span>')
    expect(study).toContain('>慢速</span>')
    expect(study).toContain('label="跟读"')
    expect(study).toContain('<ShadowRead')
    expect(matches.length).toBeGreaterThanOrEqual(2)

    const width = winningValue(css, [el], 'width')
    expect(width).toBeDefined()
    expect(width).not.toBe('100%')
    expect(width).not.toBe('100vw')
    expect(width).not.toMatch(/100\s*%/)
  })

  it('胶囊是不伸展的紧凑项，而不是 flex: 1 去均分整行', () => {
    const flex = winningValue(css, [el], 'flex')
    expect(flex ?? '0 0 auto').toMatch(/^0\s+0\s+auto$/)
    const grow = winningValue(css, [el], 'flex-grow')
    if (grow) expect(grow).toBe('0')
  })
})

describe('teach progress placement', () => {
  const action = section(study, 'className="teach-action-bar"', 'className="teach-shell"')
  const card = section(study, 'className="teach-poker"', 'className="teach-action-bar"')

  it('底栏不再放进度条，几分之几出现在卡片区域', () => {
    expect(action).not.toContain('teach-progress')
    expect(action).not.toContain('teach-progress-track')
    expect(action).not.toContain('teach-progress-fill')
    expect(study).not.toMatch(/teach-action-bar[\s\S]*?teach-progress/)
    expect(card).toMatch(/teach-card-frac/)
    expect(card).toMatch(/\{i \+ 1\} \/ \{pool\.length\}|\{idx \+ 1\} \/ \{pool\.length\}/)
    expect(css).toContain('.teach-card-frac')
    expect(css).not.toContain('.teach-progress-track')
  })

  it('顶栏仍是标题、退出、教学和练习，进度数字不顶替它们', () => {
    const top = section(study, 'className="teach-top-bar"', 'className="teach-stage"')
    expect(top).toContain('教学')
    expect(top).toContain('练习')
    expect(top).toContain('setMode(null)')
    expect(top).toContain('温习')
    expect(top).toContain('探索 ·')
    expect(top).not.toContain('teach-card-frac')
    expect(top).not.toContain('teach-progress')
    expect(css).toMatch(/\.teach-top-bar[\s\S]*safe-area-inset-top/)
  })
})

describe('teach mode switch size', () => {
  it('教学/练习在顶栏里有更大的点击区域和字号', () => {
    const font = winningValue(css, ['div.teach-mode-switch > button.chip'], 'font-size')
    const minH = winningValue(css, ['div.teach-mode-switch > button.chip'], 'min-height')
    expect(font).toBeDefined()
    const fontPx = font && font.endsWith('px') ? Number.parseFloat(font) : NaN
    if (!Number.isNaN(fontPx)) expect(fontPx).toBeGreaterThanOrEqual(13)
    expect(minH).toBeDefined()
    // 至少约 2rem / 32px，方便点按，但仍能放进顶栏 10%
    expect(minH).toMatch(/^(2rem|2\.25rem|2\.5rem|32px|36px|40px|min\()/)
  })
})

describe('teach capsule glow', () => {
  const bar = 'div.teach-action-bar'
  const pill = 'div.teach-capsules > button.teach-capsule'

  it('底栏不裁剪播放光环：overflow 可见，顶部留出阴影空间', () => {
    const overflow = winningValue(css, [bar], 'overflow')
    expect(overflow).toBe('visible')
    const padTop = winningValue(css, [bar], 'padding-top')
    expect(padTop).toBeDefined()
    const rem = padTop && padTop.endsWith('rem') ? Number.parseFloat(padTop) : NaN
    const px = padTop && padTop.endsWith('px') ? Number.parseFloat(padTop) : NaN
    if (!Number.isNaN(rem)) expect(rem).toBeGreaterThanOrEqual(0.75)
    else if (!Number.isNaN(px)) expect(px).toBeGreaterThanOrEqual(12)
    else throw new Error(`unexpected padding-top: ${padTop}`)

    const pillOverflow = winningValue(css, [pill], 'overflow')
    expect(pillOverflow).toBe('visible')
    expect(css).toContain('.transport-playing')
    expect(css).toMatch(/0\s+0\s+0\s+3px/)
  })

  it('放开 overflow 后三颗胶囊仍不能变成 100% 宽', () => {
    const width = winningValue(css, [pill], 'width')
    expect(width).toBeDefined()
    expect(width).not.toMatch(/100\s*%/)
  })
})

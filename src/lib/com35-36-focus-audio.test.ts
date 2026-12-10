import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const src = (p: string) => readFileSync(resolve(__dirname, '..', p), 'utf8')

describe('COM-35 补词/默写 autofocus', () => {
  const panel = src('components/BankVocabPanel.tsx')

  it('cloze/dictation 聚焦不再走 shouldAutofocusDrillInput 桌面端门控', () => {
    expect(panel).toContain("step.kind === 'cloze' || step.kind === 'dictation'")
    expect(panel).toContain('window.setTimeout(() => inputRef.current?.focus(), 0)')
  })

  it('每题状态在渲染期间按 stepKey 重置（iOS 手势栈内 autoFocus 生效）', () => {
    expect(panel).toContain('const [prevStepKey, setPrevStepKey] = useState(stepKey)')
    expect(panel).toContain('if (prevStepKey !== stepKey)')
    expect(panel.match(/setStatus\('idle'\)/g)?.length).toBeGreaterThanOrEqual(1)
  })

  it('cloze 与 dictation 输入框带 autoFocus 且按 stepKey 重建', () => {
    expect(panel.match(/key=\{stepKey\}/g)?.length).toBeGreaterThanOrEqual(2)
    expect(panel.match(/autoFocus/g)?.length).toBeGreaterThanOrEqual(2)
  })
})

describe('COM-36 字母听写首题自动朗读', () => {
  const spell = src('components/SpellDictation.tsx')
  const player = src('pages/CoursePlayer.tsx')

  it('挂载时自动播放第一个单词', () => {
    expect(spell).toContain('if (alreadyPlaying) return')
    expect(spell).toMatch(/useEffect\(\(\) => \{\s*\n\s*if \(alreadyPlaying\) return\s*\n\s*play\(q\.word\)/)
  })

  it('删除「重播」文字按钮，保留圆形喇叭、乌龟慢速、空格重播与「再听一次」', () => {
    expect(spell).not.toMatch(/>重播</)
    expect(spell).toContain('重播字母拼写')
    expect(spell).toContain('慢速重播')
    expect(spell).toContain('再听一次')
    expect(spell).toContain('spellSpaceReplaysWhileTyping')
  })

  it('课程封面进入手势里同步 primeLetterAudio', () => {
    expect(player).toContain('primeLetterAudio()')
  })
})

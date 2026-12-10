import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(import.meta.dirname, '../..')
const player = readFileSync(join(root, 'src/pages/CoursePlayer.tsx'), 'utf8')
const session = readFileSync(join(root, 'src/pages/CourseSession.tsx'), 'utf8')

describe('COM-28 practice audio UX', () => {
  it('playText supports fast rate for wrong-listen replay', () => {
    expect(player).toMatch(/pass: 'normal' \| 'slow' \| 'fast'/)
    expect(player).toContain("playText(current.promptAudio, 'fast')")
    expect(player).toContain('再听慢速')
  })

  it('listen / speak primary play controls are block-level min-h-12 w-full', () => {
    const listenIdx = player.indexOf('听句子')
    expect(listenIdx).toBeGreaterThan(-1)
    const window = player.slice(Math.max(0, listenIdx - 280), listenIdx + 80)
    expect(window).toContain('min-h-12')
    expect(window).toContain('w-full')
    expect(window).not.toContain('self-start')

    const speakIdx = player.indexOf('常速播放示范')
    expect(speakIdx).toBeGreaterThan(-1)
    const speakWin = player.slice(Math.max(0, speakIdx - 220), speakIdx)
    expect(speakWin).toContain('min-h-12')
    expect(speakWin).toContain('w-full')
  })

  it('autoplays listen and speak prompts on card enter', () => {
    expect(player).toContain("item.kind === 'listen'")
    expect(player).toContain("item.kind === 'speak'")
    expect(player).toContain("playText(item.promptAudio, 'normal')")
    expect(player).toContain("playText(item.sentenceDe, 'normal')")
  })

  it('CourseSession listen play is also block-level with fast wrong replay', () => {
    expect(session).toMatch(/pass: 'normal' \| 'slow' \| 'fast'/)
    expect(session).toContain("playText(item.promptAudio, 'fast')")
    const listenIdx = session.indexOf('听句子')
    const window = session.slice(Math.max(0, listenIdx - 220), listenIdx + 40)
    expect(window).toContain('min-h-12')
    expect(window).toContain('w-full')
  })
})

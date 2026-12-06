import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(import.meta.dirname, '../..')
const player = readFileSync(join(root, 'src/pages/CoursePlayer.tsx'), 'utf8')

describe('course teach enter autoplay', () => {
  it('does not clearPlay on every step change (would cancel first-card autoplay)', () => {
    expect(player).not.toMatch(/useEffect\(\(\)\s*=>\s*\{\s*clearPlay\(\)\s*\}\s*,\s*\[step,\s*unit\.id,\s*clearPlay\]\)/)
    expect(player).toContain('speakHeadword')
    expect(player).toContain('courseTeachAutoplayText')
    expect(player).toContain('unlockMobileSpeech()')
    expect(player).toContain("go('teach')")
  })

  it('go(teach) does not clearPlay, and startLesson kicks headword after prime', () => {
    expect(player).toContain("if (next !== 'teach') clearPlay()")
    expect(player).toContain('kickTeachHeadword')
    expect(player).toContain('gestureKickIdx')
    expect(player).toContain('primeMobileTtsAudio()')
  })

  it('常速/慢速 play the headword without clearPlay before speak in the handler', () => {
    // Capsule clicks call playText(item.german, ...) and do not call clearPlay in onClick
    expect(player).toContain('void playText(item.german, \'normal\')')
    expect(player).toContain('void playText(item.german, \'slow\')')
    const normalClick = player.slice(player.indexOf('void playText(item.german, \'normal\')') - 120, player.indexOf('void playText(item.german, \'normal\')') + 40)
    expect(normalClick).not.toContain('clearPlay(')
    // speakHeadword must not clearPlay before playText
    const sh = player.slice(player.indexOf('const speakHeadword'), player.indexOf('useEffect(() => {', player.indexOf('const speakHeadword')))
    expect(sh).not.toContain('clearPlay(')
    expect(sh).toContain('void playText(target, \'normal\')')
    expect(player).not.toContain('下一张')
  })
})

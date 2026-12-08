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

  it('go(teach/practice) does not clearPlay, and autoplay uses thenSlow/speakLesson', () => {
    expect(player).toContain("if (next !== 'teach' && next !== 'practice') clearPlay()")
    expect(player).toContain('kickTeachHeadword')
    expect(player).toContain('playLessonHeadword')
    expect(player).toContain('speakLesson')
    expect(player).toContain('primeMobileTtsAudio()')
  })

  it('常速/慢速 play the headword without thenSlow; autoplay uses lesson path', () => {
    expect(player).toContain("void playText(item.german, 'normal')")
    expect(player).toContain("void playText(item.german, 'slow')")
    expect(player).toContain('void playLessonHeadword(target)')
    const sh = player.slice(player.indexOf('const speakHeadword'), player.indexOf('useEffect(() => {', player.indexOf('const speakHeadword')))
    expect(sh).not.toContain('clearPlay(')
    expect(sh).toContain('playLessonHeadword')
    expect(player).not.toContain('下一张')
  })

  it('listen practice autoplays promptAudio when autoSpeak is on', () => {
    expect(player).toContain("item.kind === 'listen'")
    expect(player).toContain('item.promptAudio')
    expect(player).toContain("playText(item.promptAudio, 'normal')")
    // COM-28: speak cards also autoplay the model sentence
    expect(player).toContain("item.kind === 'speak'")
    expect(player).toContain("playText(item.sentenceDe, 'normal')")
  })
})

describe('course path stars', () => {
  it('renders stored stars only on completed nodes', () => {
    const path = readFileSync(join(root, 'src/components/CoursePath.tsx'), 'utf8')
    expect(path).toContain('unitStarsFor')
    expect(path).toContain('最好成绩')
    expect(path).toContain('course-path-stars')
  })
})

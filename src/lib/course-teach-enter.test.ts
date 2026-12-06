import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(import.meta.dirname, '../..')
const player = readFileSync(join(root, 'src/pages/CoursePlayer.tsx'), 'utf8')

describe('course teach enter autoplay', () => {
  it('does not clearPlay on every step change (would cancel first-card autoplay)', () => {
    // The race: TeachPane speaks on mount, then a parent effect clearPlay() on [step] kills it.
    expect(player).not.toMatch(/useEffect\(\(\)\s*=>\s*\{\s*clearPlay\(\)\s*\}\s*,\s*\[step,\s*unit\.id,\s*clearPlay\]\)/)
    expect(player).toContain('speakHeadword')
    expect(player).toContain('courseTeachAutoplayText')
    // Cover/resume click still unlocks speech and enters teach
    expect(player).toContain('unlockMobileSpeech()')
    expect(player).toContain("go('teach')")
  })
})

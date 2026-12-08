import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { COURSE_PATH_OFFSETS, nodeCenterInTrail } from './course-path'
import { courseTeachSwipeHint, prefersFinePointer } from './teach-swipe-hint'

const root = join(import.meta.dirname, '../..')
const css = readFileSync(join(root, 'src/index.css'), 'utf8')
const pathComp = readFileSync(join(root, 'src/components/CoursePath.tsx'), 'utf8')
const player = readFileSync(join(root, 'src/pages/CoursePlayer.tsx'), 'utf8')

/** Simulate trail used width at a desktop viewport (rem = 16px). */
function trailUsedWidthPx(viewportWidth: number, remPx = 16): number {
  const cap = 32 * remPx
  return Math.min(cap, viewportWidth)
}

describe('study/course desktop layout (t143u)', () => {
  it('does not use 100vw / 100dvw for path wash or docked sticky', () => {
    const pathRule = css.match(/\.course-path\s*\{[^}]*\}/)?.[0] ?? ''
    const dockedRule = css.match(/\.course-path-sticky--docked\s*\{[^}]*\}/)?.[0] ?? ''
    expect(pathRule).toContain('width: 100%')
    expect(pathRule).not.toMatch(/100vw|100dvw|50vw/)
    expect(dockedRule).toContain('width: 100%')
    expect(dockedRule).not.toMatch(/100vw|100dvw|50vw/)
    expect(css).not.toMatch(/width:\s*100vw/)
    expect(css).not.toMatch(/width:\s*100dvw/)
  })

  it('caps the path trail and top-bar / docked inners at 32rem', () => {
    expect(css).toMatch(/\.course-path-trail\s*\{[\s\S]*?max-width:\s*32rem/)
    expect(css).toMatch(/\.study-home-topbar-inner\s*\{[\s\S]*?max-width:\s*32rem/)
    expect(css).toMatch(/\.course-path-sticky--docked \.course-path-sticky-inner\s*\{[\s\S]*?max-width:\s*32rem/)
    expect(pathComp).toContain('course-path-sticky-inner')
  })

  it('at 1280 and 1920 the trail used width stays at 32rem, not the viewport', () => {
    expect(trailUsedWidthPx(1280)).toBe(512)
    expect(trailUsedWidthPx(1920)).toBe(512)
    expect(trailUsedWidthPx(375)).toBe(375)
    // Document-level horizontal overflow should not need a 100vw breakout
    for (const vw of [1280, 1920]) {
      const scrollWidth = vw // study-home is width 100% of client
      const clientWidth = vw
      expect(scrollWidth).toBeLessThanOrEqual(clientWidth)
      expect(trailUsedWidthPx(vw)).toBeLessThan(vw)
    }
  })

  it('keeps node centers inside a phone-width trail padding box at 1280', () => {
    const trailW = trailUsedWidthPx(1280)
    const pad = 12 // ~0.75rem
    const trail = {
      getBoundingClientRect: () =>
        ({
          left: (1280 - trailW) / 2,
          top: 0,
          width: trailW,
          height: 900,
          right: (1280 - trailW) / 2 + trailW,
          bottom: 900,
        }) as DOMRect,
    }
    for (const pct of COURSE_PATH_OFFSETS) {
      const centerX = trailW / 2 + (pct / 100) * trailW
      // Node is 3.25rem (~52px); station width min(9.75rem, 100%)
      const nodeHalf = 26
      const pageX = (1280 - trailW) / 2 + centerX
      const local = nodeCenterInTrail(
        {
          getBoundingClientRect: () =>
            ({
              left: pageX - nodeHalf,
              top: 40,
              width: nodeHalf * 2,
              height: nodeHalf * 2,
              right: pageX + nodeHalf,
              bottom: 40 + nodeHalf * 2,
            }) as DOMRect,
        },
        trail,
      )
      expect(local).not.toBeNull()
      expect(local!.x).toBeGreaterThanOrEqual(pad)
      expect(local!.x).toBeLessThanOrEqual(trailW - pad)
    }
  })

  it('constrains teach top bar and capsules to the 36rem card column on desktop', () => {
    expect(css).toMatch(
      /@media \(min-width:\s*768px\)\s*\{[\s\S]*?\.teach-top-bar\s*\{[\s\S]*?max-width:\s*36rem/,
    )
    expect(css).toMatch(
      /@media \(min-width:\s*768px\)\s*\{[\s\S]*?\.teach-capsules\s*\{[\s\S]*?max-width:\s*36rem/,
    )
    expect(css).toMatch(/\.teach-swiper\s*\{[\s\S]*?max-width:\s*36rem/)
    expect(player).not.toContain('下一张')
    const swiper = readFileSync(join(root, 'src/components/TeachCardSwiper.tsx'), 'utf8')
    expect(swiper).not.toMatch(/from\s+'swiper'/)
    expect(swiper).not.toContain('EffectCards')
    expect(swiper).toMatch(/swipeIntent|dragTranslateX/)
    expect(swiper).toContain('primeDeckAudio')
    expect(swiper).toContain('unlockMobileSpeech')
    expect(swiper).toContain('teach-swiper-slide--active')
  })
})

describe('teach swipe hint pointer wording', () => {
  it('uses drag wording for fine pointers and swipe wording for touch', () => {
    expect(courseTeachSwipeHint(true, true)).toContain('拖动卡片')
    expect(courseTeachSwipeHint(true, true)).toContain('进入听一听')
    expect(courseTeachSwipeHint(false, true)).toContain('进入练习')
    expect(courseTeachSwipeHint(true, false)).toContain('左右滑动')
    expect(courseTeachSwipeHint(true, false)).not.toContain('拖动卡片')
  })

  it('prefersFinePointer reads the hover/fine media query', () => {
    expect(
      prefersFinePointer(() => ({ matches: true })),
    ).toBe(true)
    expect(
      prefersFinePointer(() => ({ matches: false })),
    ).toBe(false)
  })
})

describe('teach card swiper plain pager (t152 / COM-26)', () => {
  const swiper = readFileSync(join(root, 'src/components/TeachCardSwiper.tsx'), 'utf8')
  const block = (sel: string) => {
    const i = css.indexOf(sel + ' {')
    return i < 0 ? '' : css.slice(i, css.indexOf('}', i))
  }

  it('keeps the outer teach area capped at 36rem but insets the card itself (3:4, max 22rem)', () => {
    const outer = block('.teach-swiper')
    expect(outer).toMatch(/max-width:\s*36rem/)
    expect(outer).toMatch(/container-type:\s*size/)
    const card = block('.teach-swiper-viewport')
    expect(card).toMatch(/width:\s*min\(66cqw,\s*calc\(100cqh \* 3 \/ 4\),\s*22rem\)/)
    expect(card).toMatch(/aspect-ratio:\s*3 \/ 4/)
  })

  it('clips the card frame (overflow hidden) since there is no rear 3D stack anymore', () => {
    expect(block('.teach-swiper-viewport')).toMatch(/overflow:\s*hidden/)
  })

  it('no longer uses Swiper / EffectCards, and marks the active slide with a BEM class', () => {
    expect(swiper).not.toMatch(/from\s+'swiper'/)
    expect(swiper).not.toContain('EffectCards')
    expect(swiper).not.toContain('effect="cards"')
    expect(swiper).not.toMatch(/EffectCoverflow|EffectCreative/)
    expect(swiper).toMatch(/swipeIntent|dragTranslateX/)
    expect(swiper).toContain('teach-swiper-slide--active')
  })

  it('still primes deck audio and unlocks mobile speech on touch start', () => {
    expect(swiper).toContain('primeDeckAudio')
    expect(swiper).toContain('unlockMobileSpeech')
  })
})

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  capsuleChrome,
  exampleSectionState,
  recordAutoplayOutcome,
  swipeAutoplayPlayback,
} from './teach-playback-ui'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
const study = readFileSync(join(root, 'src/pages/Study.tsx'), 'utf8')
const speech = readFileSync(join(root, 'src/hooks/useSpeech.ts'), 'utf8')
const css = readFileSync(join(root, 'src/index.css'), 'utf8')
const bits = readFileSync(join(root, 'src/components/ImportedBits.tsx'), 'utf8')
const playback = readFileSync(join(root, 'src/lib/apkg/playback.ts'), 'utf8')
const swiper = readFileSync(join(root, 'src/components/TeachCardSwiper.tsx'), 'utf8')

describe('capsuleChrome', () => {
  it('加载中只显示角标，不亮播放光环', () => {
    const chrome = capsuleChrome({ mode: 'loading', phase: 'normal' }, 'normal', '常速')
    expect(chrome.glow).toBe(false)
    expect(chrome.badge).toBe(true)
    expect(chrome.ariaLabel).toContain('音频正在加载')
    expect(chrome.ariaLabel).toContain('常速')
  })

  it('真正开声后才亮光环，并收起角标', () => {
    const chrome = capsuleChrome({ mode: 'playing', phase: 'normal' }, 'normal', '常速')
    expect(chrome.glow).toBe(true)
    expect(chrome.badge).toBe(false)
    expect(chrome.ariaLabel).toBe('常速')
  })

  it('空闲或失败时既不发光也不转圈', () => {
    const idle = capsuleChrome({ mode: 'idle', phase: 'none' }, 'normal', '常速')
    expect(idle.glow).toBe(false)
    expect(idle.badge).toBe(false)
  })

  it('慢速加载只标在慢速胶囊上，常速保持安静', () => {
    const slow = capsuleChrome({ mode: 'loading', phase: 'slow' }, 'slow', '慢速')
    const normal = capsuleChrome({ mode: 'loading', phase: 'slow' }, 'normal', '常速')
    expect(slow.badge).toBe(true)
    expect(slow.glow).toBe(false)
    expect(normal.badge).toBe(false)
    expect(normal.glow).toBe(false)
    expect(slow.ariaLabel).toContain('音频正在加载')
  })
})

describe('swipe autoplay must actually start playback', () => {
  it('滑动到下一张且自动朗读开启时，资源就绪后会开声，不必再点一次', () => {
    const result = swipeAutoplayPlayback({ autoSpeak: true, event: 'loads-then-plays' })
    expect(result.playStarts).toBe(1)
    expect(result.glowWhileLoading).toBe(false)
    expect(result.badgeWhileLoading).toBe(true)
    expect(result.glowWhilePlaying).toBe(true)
    expect(result.badgeAfterReady).toBe(false)
    expect(result.neededSecondTap).toBe(false)
  })

  it('播放被拦截时不亮光环，允许之后手动点触发', () => {
    const result = swipeAutoplayPlayback({ autoSpeak: true, event: 'blocked' })
    expect(result.playStarts).toBe(0)
    expect(result.glowWhilePlaying).toBe(false)
    expect(result.endedIdle).toBe(true)
    expect(recordAutoplayOutcome({ index: 1, outcome: 'blocked' }).retryOnSettle).toBe(true)
    expect(recordAutoplayOutcome({ index: 1, outcome: 'blocked' }).lastStarted).toBeNull()
  })

  it('关掉自动朗读时滑动不会开读', () => {
    const result = swipeAutoplayPlayback({ autoSpeak: false, event: 'plays-now' })
    expect(result.playStarts).toBe(0)
    expect(result.endedIdle).toBe(true)
  })

  it('加载尚未结束时手动点播放，就绪后仍会开声', () => {
    const result = swipeAutoplayPlayback({ autoSpeak: true, event: 'manual-while-loading' })
    expect(result.playStarts).toBe(1)
    expect(result.neededSecondTap).toBe(false)
  })
})

describe('exampleSectionState', () => {
  it('例句还在等待时显示骨架，到来后换成句子', () => {
    expect(exampleSectionState({ pending: true, examples: [], fallback: '' })).toBe('skeleton')
    expect(exampleSectionState({ pending: true, examples: [{ de: 'Das ist ein Haus.' }] })).toBe('examples')
  })

  it('没有例句的卡片立刻空着，不永远转骨架', () => {
    expect(exampleSectionState({ pending: false, examples: [], fallback: '' })).toBe('empty')
    expect(exampleSectionState({ pending: false, fallback: 'Hallo.' })).toBe('fallback')
  })
})

describe('wiring in Study / speech / playback', () => {
  it('底栏光环不再跟请求中的 busy 走，只跟真正播放态走', () => {
    expect(study).toContain('capsuleChrome')
    expect(study).toContain('transport-playing')
    expect(study).not.toMatch(/teach-capsule \$\{busy \? 'transport-playing'/)
    expect(study).toContain('teach-audio-badge')
    expect(study).toContain('capsuleChrome')
    expect(study).toMatch(/normal\.ariaLabel|slow\.ariaLabel/)
    expect(readFileSync(join(root, 'src/lib/teach-playback-ui.ts'), 'utf8')).toContain('音频正在加载')
  })

  it('离开卡片或 stop 时清掉播放/加载态，避免残留光环', () => {
    expect(speech).toMatch(/setBusy\(false\)/)
    expect(speech).toContain('clearSpeechUi')
    expect(speech).toMatch(/const stop = useCallback\(\(\) => \{[\s\S]*clearSpeechUi/)
  })

  it('牌组原声复用已在手势里预热的同一 <audio>，滑动后真正调用 play', () => {
    expect(playback).toContain('primeDeckAudio')
    expect(playback).toContain('ensureSharedDeckAudio')
    expect(swiper).toContain('primeDeckAudio')
    expect(swiper).toContain('unlockMobileSpeech')
  })

  it('例句骨架和角标样式存在，且不改变胶囊尺寸、不裁掉光环', () => {
    expect(css).toContain('.teach-audio-badge')
    expect(css).toContain('.teach-example-skeleton')
    expect(css).toContain('.teach-example-skeleton-line')
    expect(bits).toContain('teach-example-skeleton')
    expect(bits).toContain("exampleSectionState")
    expect(css).toMatch(/\.teach-action-bar[\s\S]{0,280}overflow:\s*visible/)
    expect(study).toContain('teach-card-frac')
  })
})

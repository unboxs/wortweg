import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
const shadow = readFileSync(join(root, 'src/components/ShadowRead.tsx'), 'utf8')
const study = readFileSync(join(root, 'src/pages/Study.tsx'), 'utf8')
const capture = readFileSync(join(root, 'src/lib/shadow-capture.ts'), 'utf8')
const session = readFileSync(join(root, 'src/lib/shadow-session.ts'), 'utf8')
const match = readFileSync(join(root, 'src/lib/shadow.ts'), 'utf8')
const recog = readFileSync(join(root, 'src/lib/shadow-recog.ts'), 'utf8')
const hook = readFileSync(join(root, 'src/hooks/useSpeech.ts'), 'utf8')
const tts = readFileSync(join(root, 'src/lib/tts.ts'), 'utf8')
const exercises = readFileSync(join(root, 'src/lib/exercises.ts'), 'utf8')

describe('shadow and mic wiring', () => {
  it('跟读比对走 normalizeShadowText，打字评分仍用 transcribed', () => {
    expect(match).toContain('export function normalizeShadowText')
    expect(match).toContain('toLowerCase')
    expect(match).toMatch(/\\[\\p\{P\}\\p\{S\}\\]/)
    expect(shadow).not.toMatch(/shadowMatch\s*=/)
    expect(session).toContain('shadowMatch')
    expect(session).toContain("lang: SHADOW_RECOG_LANG")
    expect(exercises).toContain('export const transcribed')
  })

  it('打开弹层不申请麦克风；开始聆听才在点击栈里 start', () => {
    const openStart = shadow.indexOf('const openPopup')
    const openEnd = shadow.indexOf('const replay')
    const openBlock = shadow.slice(openStart, openEnd)
    expect(openBlock).not.toContain('getUserMedia')
    expect(openBlock).not.toMatch(/recog\.start/)
    expect(openBlock).toContain('rememberQuery')

    const recogStart = shadow.indexOf('const startRecognition')
    const recogEnd = shadow.indexOf('const startRecording')
    const recogBlock = shadow.slice(recogStart, recogEnd)
    expect(recogBlock).toContain('attempt.start()')
    expect(recogBlock).not.toMatch(/setTimeout\s*\(/)
    expect(recogBlock).not.toContain('getUserMedia')
    expect(session).toContain("export const SHADOW_RECOG_LANG = 'de-DE'")
  })

  it('所有关弹层路径都立刻 stopShadowCaptureNow，不等 onend', () => {
    expect(capture).toContain('export function stopShadowCaptureNow')
    expect(capture).toMatch(/waitedForOnEnd: false/)
    expect(shadow).toContain('stopShadowCaptureNow')
    expect(shadow).toContain('const close = () => {\n    beginSession()')
    expect(shadow).toContain('onClick={close}')
    expect(shadow).toMatch(/if \(event\.key !== 'Escape'\) return[\s\S]*beginSession\(\)[\s\S]*setOpen\(false\)/)
    expect(shadow).toMatch(/if \(!open\) \{\s*beginSession\(\)/)
    expect(shadow).toMatch(/\[text, sessionKey\]/)
  })
})

describe('swipe jank wiring', () => {
  it('教学翻卡在 slide change 里不启动自动朗读或预取', () => {
    const start = study.indexOf('const goToTeachCard')
    const end = study.indexOf('const onTeachCardSettled')
    const block = study.slice(start, end)
    expect(block).toContain('stop()')
    expect(block).toContain('startTransition')
    const teachBranch = block.slice(block.indexOf('if (!practice)'), block.indexOf('startTeachAutoplay(next)'))
    expect(teachBranch).toContain('startTransition')
    expect(teachBranch).not.toContain('startTeachAutoplay')
    expect(study).toContain('scheduleTeachIdleWork')
    expect(study).toContain('shouldRenderTeachCardMedia')
    expect(study).toContain('queuePrefetch(visible)')
    expect(study).toMatch(/if \(lastAutoplayRef\.current !== visible\) startTeachAutoplay\(visible\)/)
  })
})

describe('bank TTS glow and 跟读 retry wiring', () => {
  it('非 Anki 的 speak 路径把 onPlaying 接到播放态，慢速用 isSlowPlaybackRate', () => {
    expect(hook).toContain('isSlowPlaybackRate')
    expect(hook).toContain('speechPhaseForPass')
    expect(hook).toContain('onPlaying:')
    expect(tts).toContain('notifyPlaying')
    expect(tts).toContain('onPlaying')
  })

  it('每次开始聆听都新建识别器并 bindShadowRecognition，结算不只靠 onend', () => {
    expect(shadow).toContain('bindShadowRecognition')
    expect(shadow).toContain('new Ctor()')
    expect(recog).toContain('recognitionIsFinal')
    expect(capture).toContain('opts?.running === false')
  })
})

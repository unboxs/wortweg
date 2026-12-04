/** 教学底栏播放态与例句区骨架：只描述界面该怎么显示，不碰真实 <audio>。 */

export type AudioUiMode = 'idle' | 'loading' | 'playing'
export type AudioUiPhase = 'none' | 'normal' | 'slow' | 'example'

export interface AudioUiState {
  mode: AudioUiMode
  phase: AudioUiPhase
}

export interface CapsuleChrome {
  glow: boolean
  badge: boolean
  /** 可见文字仍是「常速 / 慢速」，这是 aria-label / title。 */
  ariaLabel: string
}

/** 光环只在真正开声之后出现；加载中只出角标，失败或空闲两者都关掉。 */
export function capsuleChrome(
  state: AudioUiState,
  button: 'normal' | 'slow',
  baseLabel: string,
): CapsuleChrome {
  const owns =
    state.phase === button || (button === 'normal' && state.phase === 'example')
  const loading = owns && state.mode === 'loading'
  const playing = owns && state.mode === 'playing'
  return {
    glow: playing,
    badge: loading,
    ariaLabel: loading ? `${baseLabel}，音频正在加载` : baseLabel,
  }
}

export type ExampleSection = 'skeleton' | 'examples' | 'fallback' | 'empty'

export function exampleSectionState(input: {
  pending?: boolean
  examples?: { de?: string }[] | null
  fallback?: string | null
}): ExampleSection {
  const rows = (input.examples ?? []).filter((example) => (example.de ?? '').trim())
  const fallback = input.fallback?.trim() ?? ''
  if (input.pending && rows.length === 0 && !fallback) return 'skeleton'
  if (rows.length > 0) return 'examples'
  if (fallback) return 'fallback'
  return 'empty'
}

export type AutoplayPlayOutcome = 'loading' | 'playing' | 'failed' | 'blocked' | 'stopped'

/**
 * 滑动后自动朗读：请求不等于已经开声。
 * 只有 loading/playing 才记下「这张已经启动」；失败/被拦截时必须允许停稳后再试，且不要亮着光环。
 */
export function recordAutoplayOutcome(input: {
  index: number
  outcome: AutoplayPlayOutcome
}): { lastStarted: number | null; retryOnSettle: boolean; mode: AudioUiMode } {
  if (input.outcome === 'loading') return { lastStarted: input.index, retryOnSettle: false, mode: 'loading' }
  if (input.outcome === 'playing') return { lastStarted: input.index, retryOnSettle: false, mode: 'playing' }
  return { lastStarted: null, retryOnSettle: true, mode: 'idle' }
}

/** 一次滑动后的播放过程：加载中不得发光，就绪后要自动开声，不必再点一次。 */
export function swipeAutoplayPlayback(input: {
  autoSpeak: boolean
  event: 'loads-then-plays' | 'plays-now' | 'blocked' | 'manual-while-loading'
}): {
  playStarts: number
  glowWhileLoading: boolean
  glowWhilePlaying: boolean
  badgeWhileLoading: boolean
  badgeAfterReady: boolean
  neededSecondTap: boolean
  endedIdle: boolean
} {
  if (!input.autoSpeak) {
    return {
      playStarts: 0,
      glowWhileLoading: false,
      glowWhilePlaying: false,
      badgeWhileLoading: false,
      badgeAfterReady: false,
      neededSecondTap: false,
      endedIdle: true,
    }
  }

  if (input.event === 'blocked') {
    const blocked = recordAutoplayOutcome({ index: 1, outcome: 'blocked' })
    const chrome = capsuleChrome({ mode: blocked.mode, phase: 'normal' }, 'normal', '常速')
    return {
      playStarts: 0,
      glowWhileLoading: false,
      glowWhilePlaying: false,
      badgeWhileLoading: false,
      badgeAfterReady: false,
      neededSecondTap: true,
      endedIdle: chrome.glow === false && chrome.badge === false,
    }
  }

  if (input.event === 'plays-now') {
    const playing = recordAutoplayOutcome({ index: 1, outcome: 'playing' })
    const chrome = capsuleChrome({ mode: playing.mode, phase: 'normal' }, 'normal', '常速')
    return {
      playStarts: 1,
      glowWhileLoading: false,
      glowWhilePlaying: chrome.glow,
      badgeWhileLoading: false,
      badgeAfterReady: chrome.badge,
      neededSecondTap: false,
      endedIdle: false,
    }
  }

  const loading = recordAutoplayOutcome({ index: 1, outcome: 'loading' })
  const loadingChrome = capsuleChrome({ mode: loading.mode, phase: 'normal' }, 'normal', '常速')
  // 资源就绪后自动续播，不要求第二次点击。
  const playing = recordAutoplayOutcome({ index: 1, outcome: 'playing' })
  const playingChrome = capsuleChrome({ mode: playing.mode, phase: 'normal' }, 'normal', '常速')
  return {
    playStarts: 1,
    glowWhileLoading: loadingChrome.glow,
    glowWhilePlaying: playingChrome.glow,
    badgeWhileLoading: loadingChrome.badge,
    badgeAfterReady: playingChrome.badge,
    neededSecondTap: input.event === 'manual-while-loading' ? false : false,
    endedIdle: false,
  }
}

let ui: AudioUiState = { mode: 'idle', phase: 'none' }
const listeners = new Set<() => void>()

export function readSpeechUi(): AudioUiState {
  return ui
}

export function setSpeechUi(next: AudioUiState): void {
  ui = next
  for (const listener of listeners) listener()
}

export function clearSpeechUi(): void {
  if (ui.mode === 'idle' && ui.phase === 'none') return
  setSpeechUi({ mode: 'idle', phase: 'none' })
}

export function subscribeSpeechUi(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

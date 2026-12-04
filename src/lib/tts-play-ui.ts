import type { AudioUiPhase, AudioUiState } from './teach-playback-ui'

/** 慢速倍率用很小的容差比较，避免 0.6 与 0.60 对不上。 */
export function isSlowPlaybackRate(rate: number | undefined, slowRate: number): boolean {
  return rate != null && Number.isFinite(rate) && Number.isFinite(slowRate) && Math.abs(rate - slowRate) < 1e-6
}

/**
 * 手动点「慢速」时，整段都是慢速。
 * 教学自动朗读（常速再慢速）按当前这一遍切换胶囊。
 */
export function speechPhaseForPass(input: { entryPhase: AudioUiPhase; pass: 'normal' | 'slow' }): AudioUiPhase {
  if (input.entryPhase === 'slow' || input.pass === 'slow') return 'slow'
  if (input.entryPhase === 'example') return 'example'
  return 'normal'
}

export type TtsPlayEvent =
  | { type: 'loading'; phase: AudioUiPhase }
  | { type: 'playing'; phase: AudioUiPhase }
  | { type: 'ended' }
  | { type: 'failed' }
  | { type: 'stopped' }

/** 银行词 TTS / 系统语音的播放态：只有真正开声才发光，结束或失败要清掉。 */
export function reduceTtsPlayUi(state: AudioUiState, event: TtsPlayEvent): AudioUiState {
  if (event.type === 'loading') return { mode: 'loading', phase: event.phase }
  if (event.type === 'playing') return { mode: 'playing', phase: event.phase }
  return { mode: 'idle', phase: 'none' }
}

import { shadowMatch } from './shadow'
import type { AsrFailureCode } from '../../functions/asr-contract.ts'
import type { ShadowEngine } from './shadow-engine-choice'

/**
 * 跟读弹层的文案和识别设置。
 * 浏览器语音识别只给一段转写，不准，所以这里不做打分，也不因此翻页。
 * 识别语言保持 de-DE。
 */
export const SHADOW_RECOG_LANG = 'de-DE'

/** 没有语音识别时，录音回放大约这么久。只留在本机。 */
export const SHADOW_RECORD_MS = 3500

export interface ShadowRecognitionSettings {
  lang: typeof SHADOW_RECOG_LANG
  interimResults: false
  continuous: false
  maxAlternatives: 1
}

export function recognitionSettings(): ShadowRecognitionSettings {
  return {
    lang: SHADOW_RECOG_LANG,
    interimResults: false,
    continuous: false,
    maxAlternatives: 1,
  }
}

export function applyRecognitionConfig(recog: {
  lang: string
  interimResults: boolean
  continuous: boolean
  maxAlternatives: number
}): void {
  const settings = recognitionSettings()
  recog.lang = settings.lang
  recog.interimResults = settings.interimResults
  recog.continuous = settings.continuous
  recog.maxAlternatives = settings.maxAlternatives
}

export type ShadowPhase =
  | 'ready'
  | 'listening'
  | 'recording'
  | 'match'
  | 'mismatch'
  | 'empty'
  | 'unclear'
  | 'denied'
  | 'unsupported'
  | 'recorded'
  | 'unavailable'
  | 'self'
  | 'cloudRecording'
  | 'cloudUploading'
  | 'cloudFailed'

export type ShadowAction = 'listen' | 'retry' | 'record' | 'stop' | 'done'

export interface ShadowPanel {
  phase: ShadowPhase
  title: string
  hints: string[]
  message: string
  /** 有转写时才有，格式固定为「系统听成了：…」。 */
  heardLine: string | null
  /** 贴在转写旁边，提醒这不是评分。 */
  heardNote: string | null
  primaryLabel: string | null
  primary: ShadowAction | null
  showReplay: boolean
  showAudio: boolean
  listening: boolean
}

export interface ShadowPanelOptions {
  heard?: string
  canRecognize?: boolean
  canRecord?: boolean
  engine?: ShadowEngine
  cloudCode?: AsrFailureCode
}

export function formatHeard(heard: string | undefined | null): string | null {
  const text = heard?.trim()
  if (!text) return null
  return `系统听成了：${text}`
}

/** 打开弹层时停在说明上，不立刻开麦。没有识别能力时直接说明限制。 */
export function initialShadowPhase(canRecognize: boolean, canRecord: boolean): ShadowPhase {
  if (canRecognize) return 'ready'
  if (canRecord) return 'unsupported'
  return 'unavailable'
}

/** 按识别方式取初始阶段：云端只需要能录音，本地维持原判断。 */
export function initialShadowPhaseForEngine(
  engine: ShadowEngine,
  canRecognize: boolean,
  canRecord: boolean,
): ShadowPhase {
  if (engine === 'cloud') return canRecord ? 'ready' : 'unavailable'
  return initialShadowPhase(canRecognize, canRecord)
}

/** 云端识别失败时给用户看的中文原因，不暴露错误堆栈。 */
export function cloudFailureText(code: AsrFailureCode): string {
  switch (code) {
    case 'unavailable':
      return '云端识别还没有配置好（Cloudflare Workers AI 未绑定）。可以改回本地识别，或录一段自己回放判断。'
    case 'quota':
      return '云端识别今天的额度用完了。可以改回本地识别，或录一段自己回放判断。'
    case 'timeout':
      return '云端识别超时了。可以改回本地识别，或录一段自己回放判断。'
    case 'bad_audio':
      return '这段录音云端没法识别（可能是录音格式问题）。可以改回本地识别，或自己回放判断。'
    case 'too_large':
      return '录音太长，云端识别用不了。可以改回本地识别。'
    default:
      return '云端识别暂时不可用。可以改回本地识别，或录一段自己回放判断。'
  }
}

export type CaptureRoute = 'recognize' | 'record' | 'unavailable'

/** 「开始聆听 / 再试一次」实际能做的事。没有识别就不假装能听写。 */
export function captureRoute(canRecognize: boolean, canRecord: boolean): CaptureRoute {
  if (canRecognize) return 'recognize'
  if (canRecord) return 'record'
  return 'unavailable'
}

export function phaseAfterTranscript(target: string, transcript: string): 'match' | 'mismatch' | 'empty' {
  const heard = transcript.trim()
  if (!heard) return 'empty'
  return shadowMatch(target, heard) ? 'match' : 'mismatch'
}

export type RecogErrorKind = 'denied' | 'empty' | 'aborted' | 'unclear'

export function classifyRecogError(error: string): RecogErrorKind {
  if (error === 'not-allowed' || error === 'service-not-allowed') return 'denied'
  if (error === 'no-speech') return 'empty'
  if (error === 'aborted') return 'aborted'
  return 'unclear'
}

/** getUserMedia 被拒绝时和识别被拒绝一样说明，其他失败就不当作还能录音。 */
export function phaseForMediaError(name: string): 'denied' | 'unavailable' {
  if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') return 'denied'
  return 'unavailable'
}

export function stoppedNote(): string {
  return '已停下。准备好了可以再听一次。'
}

export function emptyRecordingNote(): string {
  return '没有录到声音。可以再录一次，或自己跟着读。'
}

let shadowDialogOpen = false

export function setShadowDialogOpen(open: boolean): void {
  shadowDialogOpen = open
}

export function isShadowDialogOpen(): boolean {
  return shadowDialogOpen
}

function panel(
  phase: ShadowPhase,
  fields: Omit<ShadowPanel, 'phase' | 'heardLine' | 'heardNote'> & { heardLine?: string | null; heardNote?: string | null },
): ShadowPanel {
  return {
    phase,
    title: fields.title,
    hints: fields.hints,
    message: fields.message,
    heardLine: fields.heardLine ?? null,
    heardNote: fields.heardNote ?? null,
    primaryLabel: fields.primaryLabel,
    primary: fields.primary,
    showReplay: fields.showReplay,
    showAudio: fields.showAudio,
    listening: fields.listening,
  }
}

export function shadowPanel(phase: ShadowPhase, opts: ShadowPanelOptions = {}): ShadowPanel {
  const heardLine = phase === 'match' || phase === 'mismatch' ? formatHeard(opts.heard) : null
  switch (phase) {
    case 'ready':
      return panel(phase, {
        title: '跟着读一遍',
        hints: [
          '先听一遍示范，再点「开始聆听」。',
          '识别经常听不准。只要采到声音，就会写「系统听成了：…」，接近或偏离都会显示。',
          '偏离了可以马上重试，不会因此翻到下一词。',
        ],
        message:
          opts.engine === 'cloud'
            ? '选了云端识别：录音会发送到 Cloudflare 的 Whisper 识别成文字，不会保存你的录音。'
            : '识别在这台设备上进行，不会上传。',
        primaryLabel: '开始聆听',
        primary: 'listen',
        showReplay: true,
        showAudio: false,
        listening: false,
      })
    case 'listening':
      return panel(phase, {
        title: '正在听你说',
        hints: [],
        message: '请把这个词读出来。停下来之后，会告诉你系统听到了什么。听偏了很常见。',
        primaryLabel: '停止',
        primary: 'stop',
        showReplay: false,
        showAudio: false,
        listening: true,
      })
    case 'recording':
      return panel(phase, {
        title: '正在录音',
        hints: [],
        message: '请跟着读。大约三秒后停止。这段录音不会上传，这个浏览器也不能把它识别成文字。',
        primaryLabel: '停止',
        primary: 'stop',
        showReplay: false,
        showAudio: false,
        listening: true,
      })
    case 'match':
      return panel(phase, {
        title: '听起来比较接近',
        hints: [],
        message: '这只是浏览器的粗听，读得顺就可以。想再确认，再听一遍后重试。',
        heardLine,
        heardNote: heardLine
          ? opts.engine === 'cloud'
            ? '云端识别的结果，不一定准'
            : '浏览器听到的，不一定准'
          : null,
        primaryLabel: '再试一次',
        primary: 'retry',
        showReplay: true,
        showAudio: false,
        listening: false,
      })
    case 'mismatch':
      return panel(phase, {
        title: '不完全一样也没关系',
        hints: [],
        message: '识别经常会听成别的词，不代表你读错了。再听一遍示范，然后重试。',
        heardLine,
        heardNote: heardLine
          ? opts.engine === 'cloud'
            ? '云端识别的结果，不一定准'
            : '浏览器听到的，不一定准'
          : null,
        primaryLabel: '再试一次',
        primary: 'retry',
        showReplay: true,
        showAudio: false,
        listening: false,
      })
    case 'empty':
      return panel(phase, {
        title: '这次没有听到内容',
        hints: [],
        message: '可以靠近一点，或者说得稍慢一点。没采到声音时，自己比着读音听辨也完全可以。',
        primaryLabel: '再试一次',
        primary: 'retry',
        showReplay: true,
        showAudio: false,
        listening: false,
      })
    case 'unclear':
      return panel(phase, {
        title: '这次没有听清',
        hints: [],
        message: '识别中断了，不一定是你的问题。再听一遍，然后重试。',
        primaryLabel: '再试一次',
        primary: 'retry',
        showReplay: true,
        showAudio: false,
        listening: false,
      })
    case 'denied':
      return panel(phase, {
        title: '麦克风没有打开',
        hints: [],
        message: '浏览器拦住了麦克风。允许之后可以重试；也可以先听示范，自己跟着读。',
        primaryLabel: '再试一次',
        primary: 'retry',
        showReplay: true,
        showAudio: false,
        listening: false,
      })
    case 'unsupported':
      return panel(phase, {
        title: '这个浏览器不能识别语音',
        hints: [],
        message: opts.canRecord
          ? '这里写不出「系统听成了…」。可以听示范后自己跟着读，也可以录一小段和示范比一比。录音不会上传。'
          : '这里写不出「系统听成了…」，也不能录音。请听示范，自己跟着读。',
        primaryLabel: opts.canRecord ? '录一段自己听' : '我读完了',
        primary: opts.canRecord ? 'record' : 'done',
        showReplay: true,
        showAudio: false,
        listening: false,
      })
    case 'recorded':
      return panel(phase, {
        title: '录好了，自己比一比',
        hints: [],
        message: '这个浏览器不能识别你说了什么，所以没有「系统听成了」。放一遍录音，和示范比一比。录音只留在这台设备上。',
        primaryLabel: '再录一次',
        primary: 'record',
        showReplay: true,
        showAudio: true,
        listening: false,
      })
    case 'unavailable':
      return panel(phase, {
        title: '这个浏览器不能采集语音',
        hints: [],
        message: '没法聆听，也没法录音。请再听示范，自己跟着读。',
        primaryLabel: '我读完了',
        primary: 'done',
        showReplay: true,
        showAudio: false,
        listening: false,
      })
    case 'self':
      return panel(phase, {
        title: '自己听辨也可以',
        hints: [],
        message: '这一轮先到这里。比着示范听自己的读音就够了。',
        primaryLabel: opts.canRecognize ? '再试一次' : opts.canRecord ? '再录一次' : null,
        primary: opts.canRecognize ? 'retry' : opts.canRecord ? 'record' : null,
        showReplay: true,
        showAudio: false,
        listening: false,
      })
    case 'cloudRecording':
      return panel(phase, {
        title: '正在录音',
        hints: [],
        message: '请跟着读。说完可以点「停止」，最长约三秒半。这段录音会发送到云端识别。',
        primaryLabel: '停止',
        primary: 'stop',
        showReplay: false,
        showAudio: false,
        listening: true,
      })
    case 'cloudUploading':
      return panel(phase, {
        title: '正在云端识别',
        hints: [],
        message: '录音已发送到 Cloudflare Whisper，稍等一下。',
        primaryLabel: null,
        primary: null,
        showReplay: false,
        showAudio: false,
        listening: true,
      })
    case 'cloudFailed':
      return panel(phase, {
        title: '云端识别没有成功',
        hints: [],
        message: cloudFailureText(opts.cloudCode ?? 'error'),
        primaryLabel: '再试一次',
        primary: 'retry',
        showReplay: true,
        showAudio: true,
        listening: false,
      })
    default:
      return assertNever(phase)
  }
}

function assertNever(phase: never): never {
  throw new Error(`unexpected shadow phase: ${String(phase)}`)
}

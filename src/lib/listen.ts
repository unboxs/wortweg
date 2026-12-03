import { Capacitor } from '@capacitor/core'

export type SpeechSource = 'native' | 'web'

export interface ListenOutcome {
  transcript: string
  source: SpeechSource
}

export type ListenDeps = {
  isNative?: () => boolean
  startNative?: (options?: { locale?: string }) => Promise<{ transcript: string }>
  listenWeb?: () => Promise<string>
}

type WebRecog = {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  continuous: boolean
  start: () => void
  abort: () => void
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((ev: { error: string }) => void) | null
  onend: (() => void) | null
}

const KNOWN = new Set(['denied', 'unavailable', 'no_speech', 'failed'])

export function listenErrorCode(err: unknown): string {
  if (err && typeof err === 'object') {
    const o = err as { code?: unknown; message?: unknown; errorMessage?: unknown }
    for (const value of [o.code, o.message, o.errorMessage]) {
      if (typeof value === 'string' && KNOWN.has(value)) return value
    }
  }
  return 'unknown'
}

/** 是否跑在 Capacitor 原生壳里（例如 iOS App）。 */
export function isNativeShell(): boolean {
  return Capacitor.isNativePlatform()
}

function createWebRecog(): WebRecog | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as {
    SpeechRecognition?: new () => WebRecog
    webkitSpeechRecognition?: new () => WebRecog
  }
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition
  return Ctor ? new Ctor() : null
}

let activeWebRecog: WebRecog | null = null

/** 浏览器 Web Speech 识别一次，德语 de-DE。 */
export function listenWeb(): Promise<string> {
  return new Promise((resolve, reject) => {
    const recog = createWebRecog()
    if (!recog) {
      reject(new Error('unavailable'))
      return
    }
    recog.lang = 'de-DE'
    recog.interimResults = false
    recog.continuous = false
    recog.maxAlternatives = 1
    let heard = ''
    let settled = false
    const done = (fn: () => void) => {
      if (settled) return
      settled = true
      if (typeof window !== 'undefined') window.clearTimeout(timer)
      if (activeWebRecog === recog) activeWebRecog = null
      fn()
    }
    const timer =
      typeof window === 'undefined'
        ? 0
        : window.setTimeout(() => {
            try {
              recog.abort()
            } catch {
              /* ignore */
            }
            done(() => (heard ? resolve(heard) : reject(new Error('no_speech'))))
          }, 8000)
    recog.onresult = (ev) => {
      heard = ev.results?.[0]?.[0]?.transcript ?? ''
    }
    recog.onerror = (ev) => {
      if (ev.error === 'aborted') {
        done(() => (heard ? resolve(heard) : reject(new Error('no_speech'))))
        return
      }
      done(() =>
        reject(new Error(ev.error === 'not-allowed' || ev.error === 'service-not-allowed' ? 'denied' : 'failed')),
      )
    }
    recog.onend = () => {
      done(() => (heard ? resolve(heard) : reject(new Error('no_speech'))))
    }
    activeWebRecog = recog
    try {
      recog.start()
    } catch {
      done(() => reject(new Error('unavailable')))
    }
  })
}

async function defaultStartNative(options?: { locale?: string }): Promise<{ transcript: string }> {
  const mod = await import('capacitor-german-speech')
  return mod.GermanSpeech.start(options)
}

/**
 * 识别一次跟读：原生壳里用 SFSpeechRecognizer 插件，否则用浏览器 Web Speech。
 * 失败时 reject，可用 listenErrorCode() 读出 denied / unavailable / no_speech / failed。
 */
export async function listenOnce(deps: ListenDeps = {}): Promise<ListenOutcome> {
  const isNative = deps.isNative ?? isNativeShell
  if (isNative()) {
    try {
      const start = deps.startNative ?? defaultStartNative
      const res = await start({ locale: 'de-DE' })
      const transcript = res?.transcript?.trim() ?? ''
      if (!transcript) throw new Error('no_speech')
      return { transcript, source: 'native' }
    } catch (err) {
      const code = listenErrorCode(err)
      if (code === 'no_speech' || code === 'denied' || code === 'unavailable' || code === 'failed') {
        throw new Error(code)
      }
      // 原生插件缺失或其它未知错误时退回网页识别，尽量不挡住跟读。
    }
  }
  const web = deps.listenWeb ?? listenWeb
  const transcript = await web()
  return { transcript, source: 'web' }
}

/** 页面卸载或改词时停掉进行中的网页识别。 */
export function abortListen(): void {
  try {
    activeWebRecog?.abort()
  } catch {
    /* ignore */
  }
  activeWebRecog = null
}

import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Mic, Volume2, X } from 'lucide-react'
import { useSpeech } from '../hooks/useSpeech'
import {
  SHADOW_RECORD_MS,
  applyRecognitionConfig,
  captureRoute,
  emptyRecordingNote,
  initialShadowPhase,
  phaseForMediaError,
  setShadowDialogOpen,
  shadowPanel,
  stoppedNote,
  type ShadowPhase,
} from '../lib/shadow-session'
import { stopShadowCaptureNow } from '../lib/shadow-capture'
import { bindShadowRecognition } from '../lib/shadow-recog'
import {
  rememberMicPermission,
  syncMicPermissionFromNavigator,
} from '../lib/shadow-mic'

interface Recog extends EventTarget {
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

function recognitionCtor(): (new () => Recog) | null {
  const w = window as unknown as {
    SpeechRecognition?: new () => Recog
    webkitSpeechRecognition?: new () => Recog
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

function canRecordAudio(): boolean {
  return typeof navigator.mediaDevices?.getUserMedia === 'function' && typeof MediaRecorder !== 'undefined'
}

function deviceSupport() {
  return { canRecognize: Boolean(recognitionCtor()), canRecord: canRecordAudio() }
}

/**
 * 跟读按钮：和播放放在同一组。点开是弹层，里面先给提示，再聆听。
 * 识别语言由 applyRecognitionConfig 写成 de-DE。结果只供参考。
 * 触发器默认是图标按钮（Mic），文字标签只用于无障碍名称和弹层标题。
 * capsule 变体用于教学底部胶囊条：和常速/慢速同款药丸，图标 + 文字标签。
 */
export function ShadowRead({
  text,
  sourceDeckId,
  audioName,
  sessionKey,
  label = '跟读',
  compact = false,
  capsule = false,
  onAttemptComplete,
}: {
  text: string
  sourceDeckId?: string
  audioName?: string
  /** 换卡时即使德语相同也要停麦关弹层。 */
  sessionKey?: string
  label?: string
  compact?: boolean
  capsule?: boolean
  /** 一次跟读流程结束（已出识别结果或录音结束 / 不可用）。不把识别对错当硬条件。 */
  onAttemptComplete?: () => void
}) {
  const { speakEntry, stop } = useSpeech()
  const titleId = useId()
  const [open, setOpen] = useState(false)
  const [phase, setPhase] = useState<ShadowPhase>(() => {
    const support = deviceSupport()
    return initialShadowPhase(support.canRecognize, support.canRecord)
  })
  const [heard, setHeard] = useState('')
  const [notice, setNotice] = useState('')
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const session = useRef(0)
  const recogRef = useRef<Recog | null>(null)
  const recRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const urlRef = useRef<string | null>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const captureRunningRef = useRef(false)
  const attemptDoneRef = useRef(false)
  const notifyAttempt = () => {
    if (attemptDoneRef.current) return
    attemptDoneRef.current = true
    onAttemptComplete?.()
  }

  const releaseUrl = () => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    urlRef.current = null
  }

  const beginSession = () => {
    session.current += 1
    const recog = recogRef.current
    recogRef.current = null
    const rec = recRef.current
    recRef.current = null
    const stream = streamRef.current
    streamRef.current = null
    const running = captureRunningRef.current
    captureRunningRef.current = false
    // 立刻停麦：不等 onend。已结束的识别器不再 abort，免得下一次 start 被立刻 aborted。
    stopShadowCaptureNow({ recog, recorder: rec, stream, running })
    return session.current
  }

  const rememberQuery = () => {
    const perms = navigator.permissions
    if (!perms?.query) return
    void syncMicPermissionFromNavigator((name) => perms.query({ name: name as PermissionName }))
  }

  useEffect(() => {
    releaseUrl()
    setAudioUrl(null)
    setHeard('')
    setNotice('')
    setOpen(false)
    attemptDoneRef.current = false
    const support = deviceSupport()
    setPhase(initialShadowPhase(support.canRecognize, support.canRecord))
    beginSession()
    return () => {
      beginSession()
      releaseUrl()
    }
    // 换词或换卡时收起弹层并停掉上一轮聆听。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, sessionKey])

  useEffect(() => {
    setShadowDialogOpen(open)
    if (!open) {
      beginSession()
      return
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      beginSession()
      setOpen(false)
    }
    const halt = () => beginSession()
    window.addEventListener('keydown', onKey)
    window.addEventListener('pagehide', halt)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialogRef.current?.focus()
    return () => {
      setShadowDialogOpen(false)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pagehide', halt)
      document.body.style.overflow = previousOverflow
      beginSession()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const support = deviceSupport()
  const view = shadowPanel(phase, { heard, canRecognize: support.canRecognize, canRecord: support.canRecord })

  const close = () => {
    beginSession()
    setOpen(false)
  }

  const openPopup = () => {
    beginSession()
    attemptDoneRef.current = false
    const next = deviceSupport()
    releaseUrl()
    setAudioUrl(null)
    setHeard('')
    setNotice('')
    const phase0 = initialShadowPhase(next.canRecognize, next.canRecord)
    setPhase(phase0)
    setOpen(true)
    // 设备不支持时也算一次尝试结束，方便课程说题放行「下一题」
    if (phase0 === 'unsupported' || phase0 === 'unavailable') notifyAttempt()
    // 只查询当前授权，不申请、不开麦。结果留给下一次点「开始聆听」。
    rememberQuery()
  }

  const replay = () => {
    void speakEntry({ german: text, sourceDeckId, audioName })
  }

  const startRecognition = () => {
    stop()
    const id = beginSession()
    releaseUrl()
    setAudioUrl(null)
    setHeard('')
    setNotice('')
    const Ctor = recognitionCtor()
    if (!Ctor) {
      setPhase(canRecordAudio() ? 'unsupported' : 'unavailable')
      return
    }
    const recog = new Ctor()
    applyRecognitionConfig(recog)
    recogRef.current = recog
    const attempt = bindShadowRecognition({
      recog,
      isCurrent: () => session.current === id,
      target: text,
      onSettle: (next, heardText) => {
        captureRunningRef.current = false
        setHeard(heardText)
        setPhase(next)
        notifyAttempt()
      },
      onDenied: () => rememberMicPermission('denied'),
    })
    setPhase('listening')
    captureRunningRef.current = true
    // 必须在这次点击的调用栈里 start，不能拖到 setTimeout。每次都用新的识别器并重新绑回调。
    const started = attempt.start()
    if (started === 'started') rememberMicPermission('granted')
    else {
      captureRunningRef.current = false
      if (session.current === id) setPhase(canRecordAudio() ? 'unsupported' : 'unavailable')
    }
  }

  const startRecording = async () => {
    stop()
    const id = beginSession()
    releaseUrl()
    setAudioUrl(null)
    setHeard('')
    setNotice('')
    if (!canRecordAudio()) {
      setPhase('unavailable')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      rememberMicPermission('granted')
      if (session.current !== id) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      streamRef.current = stream
      const rec = new MediaRecorder(stream)
      recRef.current = rec
      const chunks: Blob[] = []
      rec.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data)
      }
      rec.onstop = () => {
        stream.getTracks().forEach((track) => track.stop())
        if (streamRef.current === stream) streamRef.current = null
        if (session.current !== id) return
        captureRunningRef.current = false
        recRef.current = null
        const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' })
        if (!blob.size) {
          setNotice(emptyRecordingNote())
          setPhase(canRecordAudio() ? 'unsupported' : 'unavailable')
          return
        }
        const url = URL.createObjectURL(blob)
        urlRef.current = url
        setAudioUrl(url)
        setNotice('')
        setPhase('recorded')
        notifyAttempt()
      }
      setPhase('recording')
      captureRunningRef.current = true
      rec.start()
      window.setTimeout(() => {
        if (session.current === id && rec.state === 'recording') rec.stop()
      }, SHADOW_RECORD_MS)
    } catch (err) {
      if (session.current !== id) return
      const name = err instanceof DOMException ? err.name : ''
      const next = phaseForMediaError(name)
      if (next === 'denied') rememberMicPermission('denied')
      setPhase(next)
      notifyAttempt()
    }
  }

  const stopCapture = () => {
    if (phase === 'recording') {
      const rec = recRef.current
      if (rec && rec.state === 'recording') rec.stop()
      return
    }
    beginSession()
    setHeard('')
    setNotice(stoppedNote())
    setPhase('ready')
  }

  const onPrimary = () => {
    if (view.primary === 'stop') {
      stopCapture()
      return
    }
    if (view.primary === 'record') {
      void startRecording()
      return
    }
    if (view.primary === 'done') {
      setNotice('')
      setPhase('self')
      return
    }
    if (view.primary === 'listen' || view.primary === 'retry') {
      const route = captureRoute(Boolean(recognitionCtor()), canRecordAudio())
      if (route === 'recognize') startRecognition()
      else if (route === 'record') void startRecording()
      else setPhase('unavailable')
    }
  }

  const primaryClass = view.primary === 'stop' ? 'btn btn-ghost h-11 w-full' : 'btn btn-gold h-11 w-full'

  return (
    <>
      <button
        type="button"
        className={
          capsule
            ? `teach-capsule ${open ? 'teach-capsule-active' : ''}`
            : compact
              ? `mt-0.5 shrink-0 cursor-pointer rounded-md p-1 ${
                  open ? 'bg-amber-400/15 text-amber-800 dark:text-amber-100' : 'text-zinc-400 hover:bg-amber-400/15 hover:text-amber-500 dark:hover:text-amber-300'
                }`
              : `btn h-11 w-11 shrink-0 rounded-full px-0 ${
                  open
                    ? 'border border-amber-400/70 bg-amber-400/15 text-amber-800 dark:text-amber-100'
                    : 'btn-ghost'
                }`
        }
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={label}
        title={label}
        onClick={openPopup}
      >
        {capsule ? (
          <>
            <Mic size={15} />
            <span>{label}</span>
          </>
        ) : (
          <Mic size={compact ? 14 : 17} />
        )}
      </button>
      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              className="shadow-sheet-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={close}
            >
              <motion.div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                tabIndex={-1}
                className="shadow-sheet bg-white text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
                initial={{ y: 28, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 24, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                onClick={(event) => event.stopPropagation()}
              >
                <div className="shadow-grab sm:hidden" aria-hidden />
                <div className="flex shrink-0 items-start justify-between gap-3">
                  <p className="text-xs font-semibold tracking-wide text-amber-700 dark:text-amber-300">{label}</p>
                  <button
                    type="button"
                    onClick={close}
                    className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 dark:hover:bg-white/10"
                    aria-label="关闭"
                  >
                    <X size={16} />
                  </button>
                </div>
                <div className="shadow-sheet-body">
                  <div aria-live="polite">
                    <h2 id={titleId} className="text-lg font-semibold tracking-tight">
                      {view.title}
                    </h2>
                    <p lang="de" className="mt-3 px-1 text-3xl font-bold tracking-tight wrap-break-word">
                      {text}
                    </p>
                    {view.listening && <ListeningMark />}
                    {view.hints.length > 0 && (
                      <ul className="mt-4 space-y-2 text-left text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                        {view.hints.map((hint) => (
                          <li key={hint} className="flex gap-2">
                            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                            <span>{hint}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {view.message && (
                      <p className="mt-3 text-left text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">{view.message}</p>
                    )}
                    {notice && <p className="mt-3 text-left text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">{notice}</p>}
                    {view.heardLine && (
                      <div className="mt-4 rounded-2xl bg-amber-400/15 px-4 py-3 text-left">
                        {view.heardNote && (
                          <p className="text-[11px] font-medium text-amber-800 dark:text-amber-200">{view.heardNote}</p>
                        )}
                        <p className="mt-1 text-base font-semibold text-zinc-900 dark:text-zinc-50">{view.heardLine}</p>
                      </div>
                    )}
                    {view.showAudio && audioUrl && <audio className="mt-4 w-full" src={audioUrl} controls />}
                  </div>
                </div>
                <div className="mt-5 flex shrink-0 flex-col gap-2">
                  {view.primaryLabel && view.primary && (
                    <button type="button" className={primaryClass} onClick={onPrimary}>
                      {view.listening && <Mic size={16} />}
                      {view.primaryLabel}
                    </button>
                  )}
                  {view.showReplay && (
                    <button type="button" className="btn btn-ghost h-11 w-full" onClick={replay}>
                      <Volume2 size={16} /> 再听一遍
                    </button>
                  )}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  )
}

function ListeningMark() {
  return (
    <div className="relative mx-auto mt-5 flex h-24 w-24 items-center justify-center" aria-hidden>
      <span className="shadow-ring" />
      <span className="shadow-ring shadow-ring-late" />
      <span className="relative flex h-14 w-14 items-center justify-center rounded-full bg-amber-400 text-zinc-950 shadow-[0_0_24px_-6px_var(--color-amber-500)]">
        <Mic size={26} />
      </span>
    </div>
  )
}

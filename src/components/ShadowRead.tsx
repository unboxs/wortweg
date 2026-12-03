import { useEffect, useRef, useState } from 'react'
import { Mic } from 'lucide-react'
import { useSpeech } from '../hooks/useSpeech'
import { heardNote } from '../lib/shadow'
import { abortListen, isNativeShell, listenErrorCode, listenOnce } from '../lib/listen'

/**
 * 跟读：先听示范，再让学习者开口。
 * iOS App 里优先用系统语音识别；网站仍用浏览器 Web Speech。
 * 没有识别时尽量录音回放；两者都没有就说明原因，仍可自己跟读。
 */
export function ShadowRead({
  text,
  sourceDeckId,
  audioName,
}: {
  text: string
  sourceDeckId?: string
  audioName?: string
}) {
  const { speakEntry } = useSpeech()
  const [phase, setPhase] = useState<'idle' | 'model' | 'you' | 'hearing' | 'done'>('idle')
  const [note, setNote] = useState('')
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const urlRef = useRef<string | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)

  const clearRecording = () => {
    recorderRef.current = null
    if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    urlRef.current = null
    setAudioUrl(null)
  }

  useEffect(() => {
    abortListen()
    setPhase('idle')
    setNote('')
    clearRecording()
  }, [text])

  useEffect(
    () => () => {
      abortListen()
      if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    },
    [],
  )

  const selfDone = () => {
    abortListen()
    setPhase('done')
    setNote('这一轮跟读结束。这次没有采到可打分的声音，自己比着刚才的读音听辨即可。')
  }

  const start = async () => {
    abortListen()
    clearRecording()
    setNote('')
    setPhase('model')
    await speakEntry({ german: text, sourceDeckId, audioName })
    setPhase('hearing')
    setNote(
      isNativeShell()
        ? '请跟着读。由系统语音识别，随后会显示听到的内容。'
        : '请跟着读。',
    )

    try {
      const outcome = await listenOnce()
      setNote(heardNote(text, outcome.transcript))
      setPhase('done')
      return
    } catch (err) {
      const code = listenErrorCode(err)
      if (code === 'denied') {
        setNote('麦克风或语音识别权限被拦住了。请再听一遍，自己跟着读，读完点「我读完了」。')
        setPhase('you')
        return
      }
      if (code === 'no_speech') {
        setNote('没有听到内容。再听一遍跟着读，或点「我读完了」。')
        setPhase('you')
        return
      }
      if (code === 'failed') {
        setNote('这次没有听清。再听一遍，然后跟着读。')
        setPhase('you')
        return
      }
    }

    if (navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
        const rec = new MediaRecorder(stream)
        recorderRef.current = rec
        const chunks: Blob[] = []
        rec.ondataavailable = (e) => {
          if (e.data.size) chunks.push(e.data)
        }
        rec.onstop = () => {
          stream.getTracks().forEach((t) => t.stop())
          const url = URL.createObjectURL(new Blob(chunks, { type: rec.mimeType || 'audio/webm' }))
          urlRef.current = url
          setAudioUrl(url)
          setNote('这个环境不能给跟读打分，但录下了你的声音。放一遍，和刚才的读音比一比。录音只留在这台设备上。')
          setPhase('done')
        }
        setPhase('hearing')
        setNote('请跟着读。正在录音，大约三秒，录音只留在这台设备上。')
        rec.start()
        window.setTimeout(() => {
          if (rec.state === 'recording') rec.stop()
        }, 3500)
        return
      } catch {
        setNote('这个环境不能采集语音。请再听一遍，自己跟着读，读完点「我读完了」。')
        setPhase('you')
        return
      }
    }

    setNote('这个环境不能采集语音。请再听一遍，自己跟着读，读完点「我读完了」。')
    setPhase('you')
  }

  return (
    <div className="mx-auto mt-8 w-full max-w-md rounded-2xl border border-zinc-200 p-4 text-left dark:border-white/10">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <Mic size={15} className="text-amber-500 dark:text-amber-300" />
        跟读
      </div>
      <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">先听示范，再自己读一遍。</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-gold h-9" onClick={() => void start()} disabled={phase === 'model' || phase === 'hearing'}>
          {phase === 'model' ? '正在朗读…' : phase === 'hearing' ? '请跟着读…' : '开始跟读'}
        </button>
        {phase === 'you' && (
          <button type="button" className="btn btn-ghost h-9" onClick={selfDone}>
            我读完了
          </button>
        )}
      </div>
      {note && <p className="mt-3 text-sm leading-relaxed text-zinc-900 dark:text-zinc-50">{note}</p>}
      {audioUrl && <audio className="mt-3 w-full" src={audioUrl} controls />}
    </div>
  )
}

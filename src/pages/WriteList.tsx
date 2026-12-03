import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { X } from 'lucide-react'
import { useStore } from '../store'
import { useSpeech } from '../hooks/useSpeech'
import { transcribed } from '../lib/exercises'
import { copyAutoCue, finishAccurateCopy } from '../lib/copy-playback'
import { copyShellBox, copyShellStyle, keyboardOpen } from '../lib/copy-viewport'
import { Gloss } from '../components/Gloss'
import { TtsNotice } from '../components/TtsNotice'
import { IpaLine } from '../components/IpaLine'
import { Bar, EmptyState, SpeakButtons } from '../components/ui'

/** 新建 Headlist 之后的抄写。逐词打出来才开始冷却，手机上一次只看一个词。 */
export default function WriteList() {
  const { id } = useParams()
  const nav = useNavigate()
  const list = useStore((s) => s.lists.find((l) => l.id === id))
  const markCopied = useStore((s) => s.markCopied)
  const finishWriting = useStore((s) => s.finishWriting)
  const autoSpeak = useStore((s) => s.settings.autoSpeak)
  const rate = useStore((s) => s.settings.rate)
  const slowRate = useStore((s) => s.settings.slowRate)
  const { speakEntry } = useSpeech()
  const [typed, setTyped] = useState('')
  const [wrong, setWrong] = useState(false)
  const [holding, setHolding] = useState(false)
  const [sealed, setSealed] = useState(false)
  const playedId = useRef<string | null>(null)
  const lock = useRef<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const shellRef = useRef<HTMLDivElement>(null)
  const fullHeight = useRef(0)

  const pending = useMemo(() => {
    if (!list) return []
    const done = new Set(list.copiedIds ?? [])
    return list.entries.filter((e) => !done.has(e.id))
  }, [list])
  const entry = pending[0]
  const total = list?.entries.length ?? 0
  const doneCount = total - pending.length

  const entryId = entry?.id
  const [draftId, setDraftId] = useState(entryId)
  if (draftId !== entryId) {
    setDraftId(entryId)
    setTyped('')
    setWrong(false)
    setHolding(false)
    setSealed(false)
    lock.current = null
  }

  const writing = Boolean(list?.writePending)
  // 外壳跟可视区域。页面本身不滚动，词留在键盘上方的可见区里。
  useLayoutEffect(() => {
    const shell = shellRef.current
    if (!shell || !writing) return
    const html = document.documentElement
    const body = document.body
    const prev = {
      htmlOverflow: html.style.overflow,
      bodyOverflow: body.style.overflow,
      bodyPosition: body.style.position,
      bodyWidth: body.style.width,
      bodyTop: body.style.top,
    }
    html.style.overflow = 'hidden'
    body.style.overflow = 'hidden'
    body.style.position = 'fixed'
    body.style.top = '0'
    body.style.width = '100%'

    const apply = () => {
      const vv = window.visualViewport
      fullHeight.current = Math.max(fullHeight.current, window.innerHeight)
      const box = copyShellBox(
        { width: window.innerWidth, height: window.innerHeight },
        vv
          ? { offsetTop: vv.offsetTop, offsetLeft: vv.offsetLeft, width: vv.width, height: vv.height }
          : null,
      )
      const style = copyShellStyle(box)
      shell.style.transform = style.transform
      shell.style.width = style.width
      shell.style.height = style.height
      // 有的手机会把 innerHeight 和可视高度一起缩小，差值要跟没开键盘时的高度比。
      const open = box.top > 0 || keyboardOpen(fullHeight.current, box.height)
      shell.classList.toggle('is-keyboard', open)
      if (window.scrollX !== 0 || window.scrollY !== 0) window.scrollTo(0, 0)
    }
    apply()
    const vv = window.visualViewport
    vv?.addEventListener('resize', apply)
    vv?.addEventListener('scroll', apply)
    window.addEventListener('resize', apply)
    window.addEventListener('scroll', apply)
    const input = inputRef.current
    let timer = 0
    const onFocus = () => {
      apply()
      window.requestAnimationFrame(apply)
      window.clearTimeout(timer)
      timer = window.setTimeout(apply, 350)
    }
    input?.addEventListener('focus', onFocus)
    if (input && !input.disabled) input.focus({ preventScroll: true })
    return () => {
      window.clearTimeout(timer)
      vv?.removeEventListener('resize', apply)
      vv?.removeEventListener('scroll', apply)
      window.removeEventListener('resize', apply)
      window.removeEventListener('scroll', apply)
      input?.removeEventListener('focus', onFocus)
      html.style.overflow = prev.htmlOverflow
      body.style.overflow = prev.bodyOverflow
      body.style.position = prev.bodyPosition
      body.style.width = prev.bodyWidth
      body.style.top = prev.bodyTop
      shell.style.transform = ''
      shell.style.width = ''
      shell.style.height = ''
      shell.classList.remove('is-keyboard')
    }
  }, [writing, entryId])

  // 词一出现：自动朗读开着时，只播一遍常速。有牌组原声就播原声。同一个词不重复自动播。
  useEffect(() => {
    if (!list?.writePending || !entry) return
    const cue = copyAutoCue(autoSpeak, entry.german, rate, entry)
    if (!cue || playedId.current === entry.id) return
    playedId.current = entry.id
    void speakEntry(
      { german: cue.text, sourceDeckId: cue.sourceDeckId, audioName: cue.audioName },
      cue.rate,
    )
  }, [list?.writePending, entry?.id, entry?.german, entry?.sourceDeckId, entry?.audioName, autoSpeak, rate, speakEntry])

  if (!list)
    return (
      <div className="p-safe flex min-h-dvh items-center justify-center">
        <EmptyState title="列表不存在">
          <Link to="/lists" className="btn btn-ghost h-9">
            返回
          </Link>
        </EmptyState>
      </div>
    )

  if (!list.writePending) {
    return (
      <div className="p-safe flex min-h-dvh items-center justify-center">
        <EmptyState title="这份列表已经抄过了" desc="冷却从抄写完成时开始算。">
          <Link to={`/lists/${list.id}`} className="btn btn-gold h-9">
            查看列表
          </Link>
        </EmptyState>
      </div>
    )
  }

  const beginCooldown = () => {
    finishWriting(list.id)
    nav(`/lists/${list.id}`)
  }

  // 抄对从这次输入里开读，手机才把朗读当成用户手势。不要放到 effect 里。
  const commit = async (value: string) => {
    if (!entry || lock.current === entry.id) return
    if (!transcribed(value, entry.german)) {
      setWrong(true)
      return
    }
    const german = entry.german
    const entryId = entry.id
    const sourceDeckId = entry.sourceDeckId
    const audioName = entry.audioName
    const listId = list.id
    const remaining = pending.length - 1
    lock.current = entryId
    const playback = finishAccurateCopy({
      typed: value,
      text: german,
      autoSpeak,
      slowRate,
      sourceDeckId,
      audioName,
      play: (cue) =>
        speakEntry({ german: cue.text, sourceDeckId: cue.sourceDeckId, audioName: cue.audioName }, cue.rate),
    })
    inputRef.current?.blur()
    setSealed(true)
    if (autoSpeak) setHolding(true)
    let ready = false
    try {
      ready = await playback
    } catch {
      ready = false
    }
    if (lock.current !== entryId) return
    setHolding(false)
    if (!ready) {
      lock.current = null
      setSealed(false)
      setWrong(true)
      return
    }
    markCopied(listId, entryId)
    if (remaining <= 0) {
      finishWriting(listId)
      nav(`/lists/${listId}`)
    }
  }

  return (
    <div ref={shellRef} className="copy-shell safe-top">
      <div className="shrink-0 px-5 pt-4">
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <button
            type="button"
            onClick={() => nav(`/lists/${list.id}`)}
            className="cursor-pointer rounded-lg p-1.5 text-zinc-400 transition hover:text-zinc-700 dark:hover:text-zinc-200"
            aria-label="离开抄写"
          >
            <X size={18} />
          </button>
          <span className="shrink-0 text-xs tabular-nums text-zinc-400">
            抄写 {Math.min(doneCount + (entry ? 1 : 0), total)} / {total}
          </span>
          <Bar pct={total ? doneCount / total : 0} gold />
        </div>
      </div>

      <div className="copy-slot">
        {!entry ? (
          <div className="copy-frame justify-center text-center">
            <h1 className="text-2xl font-bold">词都抄完了</h1>
            <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">点下面开始冷却。在这之前可以离开，进度还在。</p>
            <button type="button" className="btn btn-gold mt-6" onClick={beginCooldown}>
              开始冷却
            </button>
          </div>
        ) : (
          <div className="copy-frame">
            <div className="copy-prompt">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">看着这个词，抄写一遍。抄完冷却才开始。</p>
              <h2 className="mt-3 px-2 text-4xl font-bold tracking-tight sm:text-5xl">{entry.german}</h2>
            </div>
            <div className="copy-mid">
              <motion.div key={entry.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
                <IpaLine text={entry.german} ipa={entry.ipa} fromImport={Boolean(entry.sourceDeckId)} />
                <Gloss className="mt-4">{entry.zh || '（释义待补充）'}</Gloss>
                <div className="mt-3 flex justify-center">
                  <SpeakButtons text={entry.german} sourceDeckId={entry.sourceDeckId} audioName={entry.audioName} />
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                  {autoSpeak
                    ? '出现时读一遍常速。抄对后自动再读一遍慢速，读完进入下一个。有牌组原声就播放原声。上面的按钮可以重听。'
                    : '自动朗读已关闭。抄对后自动进入下一个。上面的按钮仍然可以重听。'}
                </p>
                <TtsNotice text={entry.german} />
                <p className="mt-4 text-[11px] leading-relaxed text-zinc-400 dark:text-zinc-500">
                  纸上抄也很好。这里再打一遍，是为了确认抄写这一步真的发生了。长短不限，6 个词也可以。
                </p>
              </motion.div>
            </div>
            <div className="copy-input">
              <div className="mx-auto max-w-xs">
                <input
                  ref={inputRef}
                  lang="de"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="done"
                  disabled={sealed}
                  className={`input h-12 text-center font-mono text-base ${wrong ? 'border-red-400 dark:border-red-500/60' : ''}`}
                  placeholder="在这里抄一遍"
                  value={typed}
                  onChange={(e) => {
                    const value = e.target.value
                    if (lock.current) return
                    setTyped(value)
                    setWrong(false)
                    if (transcribed(value, entry.german)) void commit(value)
                  }}
                  onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing || e.key !== 'Enter' || lock.current) return
                    if (transcribed(typed, entry.german)) {
                      e.preventDefault()
                      void commit(typed)
                      return
                    }
                    setWrong(true)
                  }}
                />
              </div>
              {wrong && (
                <p role="alert" className="mt-3 text-sm font-medium text-red-600 dark:text-red-300">
                  不对。对照上面的词再抄一遍。
                </p>
              )}
              {holding && (
                <p role="status" className="mt-3 text-sm text-zinc-500 dark:text-zinc-400">
                  慢速朗读中，读完自动到下一个。
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

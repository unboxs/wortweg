import { useEffect, useState } from 'react'
import { Volume2 } from 'lucide-react'
import { useSpeech } from '../hooks/useSpeech'
import { mediaObjectUrl } from '../lib/apkg/playback'
import { isPlayingExample, subscribePlayingExample } from '../lib/example-playback'
import { exampleSectionState } from '../lib/teach-playback-ui'
import type { EntryExample, ImportedGrammar } from '../types'
import { ShadowRead } from './ShadowRead'

export function DeckImage({
  deckId,
  name,
  className = 'mx-auto mb-4 max-h-52 w-auto rounded-xl object-contain',
  load = true,
}: {
  deckId?: string
  name?: string
  className?: string
  /** 远离当前牌时不读 IndexedDB、不解码图片，减轻翻卡卡顿。 */
  load?: boolean
}) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!load || !deckId || !name) {
      setUrl(null)
      return
    }
    let cancelled = false
    void mediaObjectUrl(deckId, name).then((next) => {
      if (!cancelled) setUrl(next)
    })
    return () => {
      cancelled = true
    }
  }, [deckId, name, load])
  if (!url) return null
  return <img src={url} alt="" className={className} />
}

export function GrammarLine({ grammar, level }: { grammar?: ImportedGrammar; level?: string }) {
  if (!grammar && !level) return null
  const parts: string[] = []
  if (level) parts.push(level)
  if (grammar?.pos) parts.push(grammar.pos)
  if (grammar?.plural) parts.push(`复数 ${grammar.plural}`)
  if (grammar?.genitive) parts.push(`二格 ${grammar.genitive}`)
  const verb = [grammar?.pres3, grammar?.praet, grammar?.partizip].filter(Boolean)
  if (verb.length) parts.push(verb.join(' · '))
  if (grammar?.aux) parts.push(`助动词 ${grammar.aux}`)
  if (grammar?.comparative || grammar?.superlative) parts.push([grammar.comparative, grammar.superlative].filter(Boolean).join(' · '))
  if (grammar?.government) parts.push(`支配 ${grammar.government}`)
  if (grammar?.separable) parts.push(grammar.separable === '可分' ? '可分动词' : `可分 ${grammar.separable}`)
  if (grammar?.reflexive) parts.push(grammar.reflexive === '反身' ? '反身' : grammar.reflexive)
  if (grammar?.feminine) parts.push(`阴性 ${grammar.feminine}`)
  if (grammar?.verbClass) parts.push(grammar.verbClass)
  if (grammar?.nDeclension) parts.push(grammar.nDeclension)
  if (parts.length === 0) return null
  return <p className="mt-2 text-xs leading-relaxed text-zinc-400 dark:text-zinc-500">{parts.join(' · ')}</p>
}

function usePlayingExampleTick() {
  const [, bump] = useState(0)
  useEffect(() => subscribePlayingExample(() => bump((n) => n + 1)), [])
}

function ExampleSkeleton({ align }: { align: 'center' | 'start' }) {
  return (
    <div
      className={`teach-example-skeleton ${align === 'start' ? 'teach-example-skeleton-start' : ''}`}
      aria-hidden="true"
      data-testid="example-skeleton"
    >
      <span className="teach-example-skeleton-line" />
      <span className="teach-example-skeleton-line" />
    </div>
  )
}

export function ExampleList({
  examples,
  fallback,
  deckId,
  align = 'center',
  allowShadow = false,
  pending = false,
}: {
  examples?: EntryExample[]
  fallback?: string
  deckId?: string
  align?: 'center' | 'start'
  /** 教学/蒸馏：例句存在时可以跟读。没有例句就不渲染按钮。 */
  allowShadow?: boolean
  /** 例句还没就绪时用骨架占位；确认没有例句则不要一直转。 */
  pending?: boolean
}) {
  const { speakExample } = useSpeech()
  usePlayingExampleTick()
  const section = exampleSectionState({ pending, examples, fallback })
  if (section === 'skeleton') return <ExampleSkeleton align={align} />
  const rows = examples?.filter((example) => example.de) ?? []
  const shadow = (text: string, audioName?: string) =>
    allowShadow ? (
      <ShadowRead
        text={text}
        sourceDeckId={deckId}
        audioName={audioName}
        label="跟读例句"
        compact
        sessionKey={`ex:${deckId ?? ''}:${text}`}
      />
    ) : null

  if (rows.length === 0) {
    if (!fallback) return null
    const compact = align === 'start'
    return (
      <div className={`${compact ? 'mt-1 text-xs' : 'mt-3 text-sm'} italic text-zinc-400 dark:text-zinc-500 ${compact ? 'text-left' : ''}`}>
        <div className={`flex items-start gap-2 ${align === 'center' && !compact ? 'justify-center' : 'justify-start'}`}>
          <span>„{fallback}“</span>
          {shadow(fallback)}
        </div>
      </div>
    )
  }
  return (
    <ul className={`mt-3 space-y-2 text-sm ${align === 'center' ? '' : 'text-left'}`}>
      {rows.map((example, index) => {
        const playing = isPlayingExample(deckId, example.audioName)
        return (
          <li
            key={`${example.de}-${index}`}
            className="text-zinc-400 dark:text-zinc-500"
          >
            <div className={`flex items-start gap-2 italic ${align === 'center' ? 'justify-center' : 'justify-start'}`}>
              <span className={playing ? 'example-playing' : undefined}>„{example.de}“</span>
              {example.audioName && deckId && (
                <button
                  type="button"
                  className="mt-0.5 shrink-0 cursor-pointer rounded-md p-1 text-zinc-400 hover:bg-amber-400/15 hover:text-amber-500 dark:hover:text-amber-300"
                  title="播放例句原声"
                  onClick={() => void speakExample(deckId, example.audioName!)}
                >
                  <Volume2 size={14} />
                </button>
              )}
              {shadow(example.de, example.audioName)}
            </div>
            {example.zh && <div className={`text-xs not-italic text-zinc-500 ${align === 'center' ? 'text-center' : 'text-left'}`}>{example.zh}</div>}
          </li>
        )
      })}
    </ul>
  )
}

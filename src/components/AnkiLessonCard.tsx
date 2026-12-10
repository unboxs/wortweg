import { DeckImage, ExampleList, GrammarLine } from './ImportedBits'
import { IpaLine } from './IpaLine'
import { Gloss } from './Gloss'
import { TtsNotice } from './TtsNotice'
import './AnkiLessonCard.css'

export interface AnkiLessonCardProps {
  card: {
    german: string
    zh: string
    ipa?: string
    fromImport?: boolean
    example?: string
    examples?: import('../types').EntryExample[]
    grammar?: import('../types').ImportedGrammar
    level?: string
    sourceDeckId?: string
    audioName?: string
    imageName?: string
  }
  /** Always load the current card's image (parent shows only one card). Default true. */
  loadImage?: boolean
  className?: string
}

/**
 * Anki 导入牌组的正面内容：普通 .card，不是扑克牌横向翻页。
 * 图片走 DeckImage（本机 IndexedDB），例句媒体走 ExampleList。
 * 朗读胶囊、进度与翻页按钮由父级外壳负责。
 */
export default function AnkiLessonCard({
  card,
  loadImage = true,
  className,
}: AnkiLessonCardProps) {
  const hasImage = Boolean(card.imageName && card.sourceDeckId)

  return (
    <article className={`card p-5 text-center ${className ?? ''}`}>
      {hasImage && (
        <DeckImage
          deckId={card.sourceDeckId}
          name={card.imageName}
          load={loadImage !== false}
          className="anki-lesson-image mx-auto mb-4 block w-full max-w-full rounded-xl object-contain"
        />
      )}

      <h2 className="px-2 text-3xl font-bold tracking-tight sm:text-4xl">{card.german}</h2>

      <IpaLine text={card.german} ipa={card.ipa} fromImport={card.fromImport ?? true} />

      <div className="mt-4">
        <Gloss>{card.zh}</Gloss>
      </div>

      <ExampleList
        examples={card.examples}
        fallback={card.example}
        deckId={card.sourceDeckId}
        allowShadow
      />

      <GrammarLine grammar={card.grammar} level={card.level} />

      <TtsNotice text={card.german} />
    </article>
  )
}

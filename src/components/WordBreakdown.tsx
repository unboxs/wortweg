import { analyzeWord, type SegmentKind } from '../lib/word-structure'

const KIND_STYLE: Record<SegmentKind, { text: string; border: string }> = {
  'article-m': { text: 'text-sky-500', border: '#38bdf8' },
  'article-f': { text: 'text-rose-500', border: '#fb7185' },
  'article-n': { text: 'text-amber-500', border: '#f59e0b' },
  stem: { text: 'text-zinc-500 dark:text-zinc-400', border: '#a1a1aa' },
  connector: { text: 'text-zinc-400', border: '#d4d4d8' },
  diminutive: { text: 'text-violet-500', border: '#8b5cf6' },
  'verb-ending': { text: 'text-violet-500', border: '#8b5cf6' },
  'adj-ending': { text: 'text-violet-500', border: '#8b5cf6' },
}

/**
 * 单词下方的不换行结构标注：每段一列（词段在上、下划线区分、标签+小释义在下）。
 * 冠词按性别着色（阳蓝/阴红/中黄），词尾统一紫色，复合词词根带中文小释义。
 * 只有一段时不渲染（大字本身已展示）。
 */
export default function WordBreakdown({
  german,
  lemmaSet,
  glosses,
  stems,
}: {
  german: string
  lemmaSet?: ReadonlySet<string>
  glosses?: ReadonlyMap<string, string>
  stems?: ReadonlySet<string>
}) {
  const segments = analyzeWord(german, { lemmaSet, glosses, stems })
  if (segments.length < 2) return null
  return (
    <div
      className="mt-1 flex flex-wrap items-start justify-center gap-x-1.5"
      role="note"
      aria-label={`构词：${segments.map((s) => `${s.text}，${s.label}`).join('；')}`}
    >
      {segments.map((seg, i) => {
        const style = KIND_STYLE[seg.kind]
        return (
          <span key={i} className="inline-flex flex-col items-center">
            <span
              className={`whitespace-nowrap border-b-2 px-0.5 text-[15px] font-semibold leading-tight ${style.text}`}
              style={{ borderColor: style.border, borderBottomStyle: seg.kind === 'connector' ? 'dashed' : 'solid' }}
              lang="de"
            >
              {seg.text}
            </span>
            <span className={`whitespace-nowrap text-[10px] leading-tight ${style.text}`}>
              {seg.label}
              {seg.gloss ? ` · ${seg.gloss}` : ''}
            </span>
          </span>
        )
      })}
    </div>
  )
}

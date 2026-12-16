import { analyzeWord, articleOf, type SegmentKind, type WordMaps } from '../lib/word-structure'

const KIND_STYLE: Record<SegmentKind, { text: string; border: string }> = {
  'article-m': { text: 'text-sky-500', border: '#38bdf8' },
  'article-f': { text: 'text-rose-500', border: '#fb7185' },
  'article-n': { text: 'text-amber-500', border: '#f59e0b' },
  stem: { text: 'text-zinc-500 dark:text-zinc-400', border: '#a1a1aa' },
  connector: { text: 'text-zinc-400', border: '#d4d4d8' },
  prefix: { text: 'text-teal-500', border: '#14b8a6' },
  diminutive: { text: 'text-violet-500', border: '#8b5cf6' },
  'noun-suffix': { text: 'text-violet-500', border: '#8b5cf6' },
  'adj-suffix': { text: 'text-fuchsia-500', border: '#d946ef' },
  'verb-ending': { text: 'text-purple-500', border: '#a855f7' },
  'adj-ending': { text: 'text-fuchsia-500', border: '#d946ef' },
  plural: { text: 'text-orange-500', border: '#f97316' },
}

/**
 * 单词下方的引线式结构标注（左对齐、词不换行）：
 * 每段一列，词段在上，SVG 折线从词段左端垂直下落再向右引出，标签挂在引线末端。
 * 冠词按性别着色（阳蓝/阴红/中黄），派生前缀青、词尾紫，连接音虚线。
 * 只有一段时不渲染（大字本身已展示）。
 */
export default function WordBreakdown({
  german,
  wordMaps,
}: {
  german: string
  wordMaps?: WordMaps
}) {
  const segments = analyzeWord(german, {
    lemmaSet: wordMaps?.lemmaSet,
    glosses: wordMaps?.glosses,
    stems: wordMaps?.stems,
    genders: wordMaps?.genders,
  })
  if (segments.length < 2) return null
  return (
    <div
      className="mt-1 flex w-full max-w-full flex-nowrap items-start justify-start gap-x-2.5 overflow-x-auto pb-0.5 text-left"
      role="note"
      aria-label={`构词：${segments.map((s) => `${s.text}，${s.label}`).join('；')}`}
    >
      {segments.map((seg, i) => {
        const style = KIND_STYLE[seg.kind] ?? KIND_STYLE.stem
        return (
          <span key={i} className="inline-flex shrink-0 flex-col items-start">
            <span
              className={`whitespace-nowrap px-0.5 text-[15px] font-semibold leading-tight ${style.text}`}
              lang="de"
            >
              {seg.text}
            </span>
            {/* 引线：从词段左端垂直下落，再向右拐到标签起点 */}
            <svg width="18" height="9" viewBox="0 0 18 9" aria-hidden className="mt-0.5 shrink-0">
              <path
                d="M1 0 V5 H17"
                fill="none"
                stroke={style.border}
                strokeWidth="1"
                strokeDasharray={seg.kind === 'connector' ? '2 2' : undefined}
              />
            </svg>
            <span className={`-mt-px whitespace-nowrap pl-[18px] text-[10px] leading-tight ${style.text}`}>
              {seg.label}
              {seg.gender ? ` · ${articleOf(seg.gender)}` : ''}
              {seg.gloss ? ` · ${seg.gloss}` : ''}
            </span>
          </span>
        )
      })}
    </div>
  )
}

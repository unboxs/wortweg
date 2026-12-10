import { Link } from 'react-router-dom'

type Props = {
  compact?: boolean
}

/** 通往「变位大冒险」的入口卡片（Duo 风格，绿色 3D 按钮）。 */
export default function QuestBridgeBanner({ compact = false }: Props) {
  return (
    <Link
      to="/quest"
      className="card btn btn-3d btn-duo-green flex items-center gap-3 no-underline"
      style={{ minHeight: 44 }}
      aria-label="去变位练习"
    >
      <span
        className="grid shrink-0 place-items-center rounded-full bg-white/20 text-xl"
        style={{ width: compact ? 36 : 44, height: compact ? 36 : 44 }}
        aria-hidden
      >
        ⚡
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-base font-bold leading-tight">去变位练习</span>
        {!compact && (
          <span className="mt-0.5 text-sm leading-snug opacity-90">
            巩固 sein / haben / 现在时变位（走遍德国动词课）
          </span>
        )}
      </span>
      <span className="ml-auto shrink-0 text-lg opacity-80" aria-hidden>
        ›
      </span>
    </Link>
  )
}

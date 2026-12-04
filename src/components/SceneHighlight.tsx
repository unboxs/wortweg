import { splitHighlight } from '../lib/scenes'

/**
 * 对话句里的目标短语：只变色（复用 .example-playing），不加背景块，避免高度/换行跳动。
 */
export function SceneHighlight({
  line,
  highlight,
  active = true,
}: {
  line: string
  highlight: string
  active?: boolean
}) {
  if (!active || !highlight.trim()) {
    return <span lang="de">{line}</span>
  }
  const parts = splitHighlight(line, highlight)
  if (!parts.match) return <span lang="de">{line}</span>
  return (
    <span lang="de">
      {parts.before}
      <span className="example-playing">{parts.match}</span>
      {parts.after}
    </span>
  )
}

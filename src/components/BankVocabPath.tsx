import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Check, Lock, Play } from 'lucide-react'
import { nodeCenterInTrail, offsetForIndex, snakePathThroughCenters } from '../lib/course-path'
import './bank-path.css'

export type BankPathChapterNode = {
  number: number
  newCount: number
  reviewCount: number
}

type NodeState = 'completed' | 'current' | 'locked'

/** COM-41: 首次进入只渲染当前章附近一段，滚动到哨兵再继续展开。 */
const WINDOW_BEFORE = 8
const INITIAL_COUNT = 24
const STEP = 24

/**
 * 背单词线路图：复用 CoursePath 的 .course-path* 样式。
 * 已完成 / 当前可点；未解锁不可点。
 * COM-41: 可点击区域铺满一行（button.course-path-link 见 bank-path.css），
 * 画与课程线路图相同的 snake 连接线，并按需分批渲染章节。
 */
export default function BankVocabPath({
  chapters,
  completed,
  currentChapter,
  onSelectChapter,
}: {
  chapters: BankPathChapterNode[]
  completed: ReadonlySet<number>
  currentChapter: number
  onSelectChapter: (n: number) => void
}) {
  const trailRef = useRef<HTMLDivElement | null>(null)
  const nodeRefs = useRef<Map<number, HTMLDivElement>>(new Map())
  const currentRef = useRef<HTMLDivElement | null>(null)
  const topSentinelRef = useRef<HTMLDivElement | null>(null)
  const bottomSentinelRef = useRef<HTMLDivElement | null>(null)
  const [snakeD, setSnakeD] = useState('')
  const [snakeSize, setSnakeSize] = useState({ w: 0, h: 0 })
  const [range, setRange] = useState<{ start: number; end: number }>({ start: 0, end: 0 })

  const currentIdx = chapters.findIndex((c) => c.number === currentChapter)

  // 章节列表首次就绪或当前章变化时，把窗口重置到当前章附近。
  useEffect(() => {
    if (chapters.length === 0) return
    const ci = currentIdx < 0 ? 0 : currentIdx
    const start = Math.max(0, ci - WINDOW_BEFORE)
    setRange({ start, end: Math.min(chapters.length, start + INITIAL_COUNT) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapters.length, currentChapter])

  // 滚动到上/下哨兵时向对应方向再展开一批（已完成章节可向上翻到并打开）。
  useEffect(() => {
    const top = topSentinelRef.current
    const bottom = bottomSentinelRef.current
    if (!top && !bottom) return
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          setRange((r) => {
            if (entry.target === top && r.start > 0) {
              return { ...r, start: Math.max(0, r.start - STEP) }
            }
            if (entry.target === bottom && r.end < chapters.length) {
              return { ...r, end: Math.min(chapters.length, r.end + STEP) }
            }
            return r
          })
        }
      },
      { rootMargin: '400px 0px' },
    )
    if (top) io.observe(top)
    if (bottom) io.observe(bottom)
    return () => io.disconnect()
  }, [chapters.length, range.start, range.end])

  const measureSnake = () => {
    const trail = trailRef.current
    if (!trail) return
    const points: Array<{ x: number; y: number }> = []
    for (let i = range.start; i < range.end; i++) {
      const el = nodeRefs.current.get(chapters[i].number)
      if (!el) continue
      points.push(nodeCenterInTrail(el, trail))
    }
    const w = trail.clientWidth
    const h = trail.clientHeight
    const d = snakePathThroughCenters(points)
    setSnakeSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }))
    setSnakeD((prev) => (prev === d ? prev : d))
  }

  useLayoutEffect(() => {
    if (chapters.length === 0) return
    measureSnake()
    const trail = trailRef.current
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => measureSnake()) : null
    if (trail && ro) ro.observe(trail)
    const onResize = () => measureSnake()
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('resize', onResize)
      ro?.disconnect()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapters.length, range.start, range.end])

  // 进入 tab 时把当前章定位到屏幕中心（不是滚到刚好可见的边缘）。
  useEffect(() => {
    const el = currentRef.current
    if (!el) return
    el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapters.length, currentChapter])

  if (chapters.length === 0) return null

  const stateFor = (n: number): NodeState => {
    if (completed.has(n)) return 'completed'
    if (n === currentChapter) return 'current'
    return 'locked'
  }

  const setNodeRef = (n: number, el: HTMLDivElement | null) => {
    if (el) nodeRefs.current.set(n, el)
    else nodeRefs.current.delete(n)
  }

  return (
    <section className="course-path" aria-label="背单词线路图">
      <div className="course-path-summary">
        <div className="course-path-summary-head">
          <span className="course-path-summary-title">背单词线路图</span>
          <span className="course-path-summary-count">
            已完成 {completed.size} / {chapters.length} 章 · 当前第 {currentChapter} 章
          </span>
        </div>
      </div>
      <div ref={trailRef} className="course-path-trail">
        <svg
          className="course-path-snake"
          width={snakeSize.w || 0}
          height={snakeSize.h || 0}
          viewBox={snakeSize.w && snakeSize.h ? `0 0 ${snakeSize.w} ${snakeSize.h}` : undefined}
          preserveAspectRatio="none"
          aria-hidden
        >
          {snakeD ? <path d={snakeD} fill="none" className="course-path-snake-stroke" /> : null}
        </svg>

        {range.start > 0 ? <div ref={topSentinelRef} className="bank-path-sentinel" aria-hidden /> : null}
        {chapters.slice(range.start, range.end).map((ch, di) => {
          const i = range.start + di
          const state = stateFor(ch.number)
          const clickable = state === 'completed' || state === 'current'
          return (
            <div key={ch.number} className="course-path-row">
              <button
                type="button"
                disabled={!clickable}
                className="course-path-link"
                onClick={() => {
                  if (clickable) onSelectChapter(ch.number)
                }}
                aria-label={`第 ${ch.number} 章`}
              >
                <div
                  className={`course-path-station course-path-station--${state}`}
                  style={{ ['--path-offset' as string]: `${offsetForIndex(i)}%` }}
                  ref={(el) => {
                    setNodeRef(ch.number, el)
                    if (state === 'current') currentRef.current = el
                  }}
                >
                  <div className={`course-path-node course-path-node--${state} ${state === 'current' ? 'course-path-node--pulse' : ''}`}>
                    <span className="course-path-order tabular-nums">{ch.number}</span>
                    {state === 'locked' ? <Lock size={15} className="course-path-node-glyph" /> : null}
                    {state === 'completed' ? (
                      <Check size={17} strokeWidth={2.5} className="course-path-node-glyph" />
                    ) : null}
                    {state === 'current' ? (
                      <Play size={15} fill="currentColor" className="course-path-node-glyph" />
                    ) : null}
                  </div>
                  <div className="course-path-meta">
                    <div className={`course-path-title ${state === 'locked' ? 'course-path-title--muted' : ''}`}>
                      第 {ch.number} 章
                    </div>
                    <div className="course-path-kindline">
                      <span>
                        {state === 'locked'
                          ? '未解锁'
                          : state === 'completed'
                            ? '已完成 · 可重温'
                            : `${ch.newCount} 新词${ch.reviewCount > 0 ? ` · ${ch.reviewCount} 重温` : ''}`}
                      </span>
                    </div>
                  </div>
                </div>
              </button>
            </div>
          )
        })}
        {range.end < chapters.length ? <div ref={bottomSentinelRef} className="bank-path-sentinel" aria-hidden /> : null}
      </div>
    </section>
  )
}

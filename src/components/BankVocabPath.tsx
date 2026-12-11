import { Check, Lock, Play } from 'lucide-react'
import { offsetForIndex } from '../lib/course-path'

export type BankPathChapterNode = {
  number: number
  newCount: number
  reviewCount: number
}

type NodeState = 'completed' | 'current' | 'locked'

/**
 * 背单词线路图：复用 CoursePath 的 .course-path* 样式。
 * 已完成 / 当前可点；未解锁不可点。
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
  if (chapters.length === 0) return null

  const stateFor = (n: number): NodeState => {
    if (completed.has(n)) return 'completed'
    if (n === currentChapter) return 'current'
    return 'locked'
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
      <div className="course-path-trail">
        {chapters.map((ch, i) => {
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
                >
                  <div className={`course-path-node course-path-node--${state}`}>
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
      </div>
    </section>
  )
}

import { useEffect, useMemo, useRef } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, Check, Lock, Play } from 'lucide-react'
import { A1_COURSE, A1_UNITS } from '../data/courses/a1-path'
import {
  completedCount,
  currentUnitId,
  isUnitCompleted,
  isUnitUnlocked,
  loadCourseProgress,
  pathCta,
  reinforceCtas,
  wordsInProgressFor,
} from '../lib/course-progress'
import { buildCoursePathNodes, kindChip } from '../lib/course-path'

/**
 * Study-home course catalog as a winding game path (not a list).
 */
export default function CoursePath() {
  const progress = loadCourseProgress()
  const path = pathCta(progress)
  const reinforce = reinforceCtas(progress)
  const done = completedCount(progress)
  const cur = currentUnitId(progress)
  const midUnit = progress.inProgress?.unitId ?? null
  const trailRef = useRef<HTMLDivElement | null>(null)
  const currentRef = useRef<HTMLDivElement | null>(null)

  const nodes = useMemo(
    () =>
      buildCoursePathNodes({
        units: A1_UNITS,
        completedUnitIds: progress.completedUnitIds,
        currentUnitId: cur,
        isUnlocked: (id) => isUnitUnlocked(progress, id),
        midProgressUnitId: midUnit && !isUnitCompleted(progress, midUnit) ? midUnit : null,
      }),
    // progress is a snapshot object; recompute from stable fields
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [progress.completedUnitIds.join(','), cur, midUnit, progress.updatedAt],
  )

  useEffect(() => {
    currentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [cur])

  return (
    <section className="course-path card w-full border-amber-400/50 bg-gradient-to-br from-amber-50 via-white to-white p-5 dark:border-amber-400/30 dark:from-amber-400/15 dark:via-zinc-900/80 dark:to-zinc-900/60">
      <div className="flex items-center gap-2 font-semibold">
        <BookOpen size={16} className="text-amber-500 dark:text-amber-300" /> 课程
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-2">
        <div>
          <div className="text-base font-semibold tracking-tight">{A1_COURSE.title}</div>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{A1_COURSE.description}</p>
        </div>
        <div className="shrink-0 text-xs tabular-nums text-zinc-500">已完成 {done} / 15 课</div>
      </div>

      {path.kind !== 'done' ? (
        <Link to={`/course/${path.unitId}`} className="btn btn-gold mt-4 w-full">
          {path.label}
        </Link>
      ) : (
        <div className="mt-4 rounded-xl bg-emerald-50 px-3 py-2 text-center text-sm text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300">
          全部完成 · 可以复习或练错题
        </div>
      )}

      <div className="mt-2 flex flex-col gap-2">
        {reinforce.map((r) => {
          if (r.kind === 'errors') {
            return (
              <Link key={r.kind} to="/course/errors" className="btn btn-ghost w-full border border-amber-400/40">
                {r.label}（{r.count}）
              </Link>
            )
          }
          if (r.kind === 'due') {
            return (
              <Link key={r.kind} to="/course/review" className="btn btn-ghost w-full border border-amber-400/40">
                {r.label}（{r.count}）
              </Link>
            )
          }
          return (
            <Link key={r.kind} to="/course/review" className="btn btn-ghost w-full">
              {r.label}
            </Link>
          )
        })}
      </div>

      <div ref={trailRef} className="course-path-trail mt-5">
        <div className="course-path-line" aria-hidden />
        {nodes.map((node) => {
          const chip = kindChip(node.unit.kind)
          const isCurrent = node.state === 'current'
          const body = (
            <>
              <div
                className={`course-path-node course-path-node--${node.state} ${isCurrent ? 'course-path-node--pulse' : ''}`}
                aria-hidden
              >
                {node.state === 'locked' && <Lock size={16} />}
                {node.state === 'completed' && <Check size={18} strokeWidth={2.5} />}
                {node.state === 'current' && <Play size={16} fill="currentColor" />}
                <span className="course-path-kind">{chip}</span>
              </div>
              <div className="course-path-meta">
                {isCurrent ? (
                  <>
                    <div className="course-path-title">{node.unit.title}</div>
                    {node.midProgress ? <span className="course-path-badge">学习中</span> : null}
                  </>
                ) : node.state === 'completed' ? (
                  <div className="course-path-caption">
                    {node.unit.order}. {node.unit.title}
                  </div>
                ) : (
                  <div className="course-path-caption course-path-caption--muted">{node.unit.order}</div>
                )}
              </div>
            </>
          )

          const rowClass = `course-path-row course-path-row--${node.side} course-path-row--${node.state}`

          if (node.state === 'locked') {
            return (
              <div key={node.unit.id} className={rowClass} aria-disabled="true">
                {body}
              </div>
            )
          }

          return (
            <div
              key={node.unit.id}
              ref={isCurrent ? currentRef : undefined}
              className={rowClass}
            >
              <Link to={`/course/${node.unit.id}`} className="course-path-link">
                {body}
              </Link>
            </div>
          )
        })}
      </div>
    </section>
  )
}

/** Kept for tests that still look for the home card entry point name. */
export function CourseHomeCard() {
  return <CoursePath />
}

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlignLeft,
  BookOpen,
  Check,
  Star,
  Hash,
  Languages,
  Link2,
  Lock,
  MapPin,
  PenLine,
  Play,
} from 'lucide-react'
import type { CourseUnitKind } from '../data/courses/types'
import { courseById, unitsOfCourse } from '../data/courses/catalog'
import {
  activeCourseIdOf,
  completedCount,
  unitStarsFor,
  currentUnitId,
  isUnitCompleted,
  isUnitUnlocked,
  loadCourseProgress,
  pathCta,
  reinforceCtas,
} from '../lib/course-progress'
import {
  buildCoursePathNodes,
  buildCoursePathSections,
  kindChip,
  nodeCenterInTrail,
  snakePathThroughCenters,
  type CoursePathNode,
} from '../lib/course-path'

function KindIcon({ kind }: { kind: CourseUnitKind }) {
  const label = kindChip(kind)
  const props = { size: 15, 'aria-label': label, strokeWidth: 2.25 as const }
  switch (kind) {
    case 'words':
      return <BookOpen {...props} />
    case 'scene':
      return <MapPin {...props} />
    case 'skill-spell':
      return <PenLine {...props} />
    case 'skill-numbers':
      return <Hash {...props} />
    case 'practice-match':
      return <Link2 {...props} />
    case 'practice-translate':
      return <Languages {...props} />
    case 'practice-sentences':
      return <AlignLeft {...props} />
    default:
      return <BookOpen {...props} />
  }
}

/**
 * Study-home course catalog as a winding game path (not a list).
 */
export default function CoursePath() {
  const progress = loadCourseProgress()
  const activeCourseId = activeCourseIdOf(progress)
  const course = courseById(activeCourseId)
  const units = unitsOfCourse(activeCourseId)
  const path = pathCta(progress, activeCourseId)
  const reinforce = reinforceCtas(progress)
  const done = completedCount(progress, activeCourseId)
  const cur = currentUnitId(progress, activeCourseId)
  const midUnit = progress.inProgress?.unitId ?? null
  const trailRef = useRef<HTMLDivElement | null>(null)
  const currentRef = useRef<HTMLDivElement | null>(null)
  const nodeRefs = useRef<Map<string, HTMLDivElement>>(new Map())
  const [snakeD, setSnakeD] = useState('')
  const [snakeSize, setSnakeSize] = useState({ w: 0, h: 0 })
  const [stickyDocked, setStickyDocked] = useState(false)
  const stickySentinelRef = useRef<HTMLDivElement | null>(null)

  const nodes = useMemo(
    () =>
      buildCoursePathNodes({
        units,
        completedUnitIds: progress.completedUnitIds,
        currentUnitId: cur,
        isUnlocked: (id) => isUnitUnlocked(progress, id),
        midProgressUnitId: midUnit && !isUnitCompleted(progress, midUnit) ? midUnit : null,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [units, progress.completedUnitIds.join(','), cur, midUnit, progress.updatedAt],
  )

  const sections = useMemo(() => buildCoursePathSections(nodes, activeCourseId), [nodes, activeCourseId])
  const progressPct = units.length > 0 ? Math.round((done / units.length) * 100) : 0

  const measureSnake = () => {
    const trail = trailRef.current
    if (!trail) return
    const points: Array<{ x: number; y: number }> = []
    for (const node of nodes) {
      const el = nodeRefs.current.get(node.unit.id)
      if (!el) continue
      // Measure the circle (.course-path-node), not the station+title chip.
      points.push(nodeCenterInTrail(el, trail))
    }
    const w = trail.clientWidth
    const h = trail.clientHeight
    const d = snakePathThroughCenters(points)
    setSnakeSize(prev => (prev.w === w && prev.h === h ? prev : { w, h }))
    setSnakeD(prev => (prev === d ? prev : d))
  }

  useLayoutEffect(() => {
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
  }, [nodes])

  useEffect(() => {
    const el = currentRef.current
    if (!el) return
    // Prefer scrollIntoView with margin via CSS scroll-margin-top on .course-path-station
    el.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [cur])

  const setNodeRef = (id: string, el: HTMLDivElement | null) => {
    if (el) nodeRefs.current.set(id, el)
    else nodeRefs.current.delete(id)
  }

  useLayoutEffect(() => {
    const bar = document.querySelector('.study-home-topbar') as HTMLElement | null
    if (!bar) return
    const apply = () => {
      const h = bar.getBoundingClientRect().height
      document.documentElement.style.setProperty('--study-home-topbar-h', `${h}px`)
    }
    apply()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(apply) : null
    ro?.observe(bar)
    window.addEventListener('resize', apply)
    return () => {
      window.removeEventListener('resize', apply)
      ro?.disconnect()
    }
  }, [])

  useEffect(() => {
    const sentinel = stickySentinelRef.current
    if (!sentinel) return
    const topbarH = () => {
      const raw = getComputedStyle(document.documentElement).getPropertyValue('--study-home-topbar-h').trim()
      const n = parseFloat(raw)
      return Number.isFinite(n) ? n : 92
    }
    const io = new IntersectionObserver(
      ([entry]) => setStickyDocked(!entry.isIntersecting),
      { root: null, threshold: 0, rootMargin: `-${topbarH()}px 0px 0px 0px` },
    )
    io.observe(sentinel)
    return () => io.disconnect()
  }, [])

  return (
    <section className="course-path w-full">
      <div ref={stickySentinelRef} className="course-path-sticky-sentinel" aria-hidden />
      <div className={`course-path-sticky${stickyDocked ? ' course-path-sticky--docked' : ''}`}>
        <div className="course-path-sticky-inner">
          <div className="flex items-center gap-2">
            <BookOpen size={16} className="text-duo" />
            <div className="min-w-0">
              <div className="text-base font-semibold tracking-tight">{course.title}</div>
            </div>
          </div>
          <div className="course-path-progress mt-2">
            <div className="course-path-progress-track" aria-hidden>
              <div className="course-path-progress-fill" style={{ width: `${progressPct}%` }} />
            </div>
            <div className="mt-1 text-[11px] tabular-nums text-zinc-500">已完成 {done} / {units.length} 课</div>
          </div>

          {path.kind !== 'done' ? (
            <Link to={`/course/${path.unitId}`} className="btn btn-gold mt-3 w-full">
              {path.label}
            </Link>
          ) : (
            <div className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-center text-sm text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300">
              全部完成 · 可以复习或练错题
            </div>
          )}

          {reinforce.length > 0 && (
            <div className="course-path-reinforce mt-2">
              {reinforce.map((r) => {
                if (r.kind === 'errors') {
                  return (
                    <Link key={r.kind} to="/course/errors" className="course-path-reinforce-chip">
                      {r.label}（{r.count}）
                    </Link>
                  )
                }
                if (r.kind === 'due') {
                  return (
                    <Link key={r.kind} to="/course/review" className="course-path-reinforce-chip">
                      {r.label}（{r.count}）
                    </Link>
                  )
                }
                return (
                  <Link key={r.kind} to="/course/review" className="course-path-reinforce-chip">
                    {r.label}
                  </Link>
                )
              })}
            </div>
          )}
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
          {snakeD ? (
            <path d={snakeD} fill="none" className="course-path-snake-stroke" />
          ) : null}
        </svg>

        {sections.map((section) => (
          <div key={section.id} className="course-path-section">
            <div className="course-path-section-banner">
              <span className="font-semibold">{section.title}</span>
              <span className="tabular-nums text-zinc-500">
                已完成 {section.completedInSection} / {section.totalInSection}
              </span>
            </div>
            {section.nodes.map((node) => (
              <PathStation
                key={node.unit.id}
                node={node}
                isFocus={node.state === 'current'}
                setNodeRef={setNodeRef}
                currentRef={currentRef}
                pathCtaUnitId={path.kind !== 'done' ? path.unitId : null}
                stars={node.state === 'completed' ? unitStarsFor(progress, node.unit.id) : null}
              />
            ))}
          </div>
        ))}
      </div>
    </section>
  )
}

function PathStation({
  node,
  isFocus,
  setNodeRef,
  currentRef,
  pathCtaUnitId,
  stars,
}: {
  node: CoursePathNode
  isFocus: boolean
  setNodeRef: (id: string, el: HTMLDivElement | null) => void
  currentRef: { current: HTMLDivElement | null }
  pathCtaUnitId: string | null
  stars: 1 | 2 | 3 | 4 | 5 | null
}) {
  const chip = kindChip(node.unit.kind)
  const locked = node.state === 'locked'
  const body = (
    <div
      className={`course-path-station course-path-station--${node.state}`}
      style={{ ['--path-offset' as string]: `${node.offsetPercent}%` }}
      ref={(el) => {
        if (isFocus) currentRef.current = el
      }}
    >
      <div
        className={`course-path-node course-path-node--${node.state} ${
          isFocus ? 'course-path-node--pulse' : ''
        }`}
        ref={(el) => setNodeRef(node.unit.id, el)}
      >
        <span className="course-path-order tabular-nums">{node.unit.order}</span>
        {node.state === 'locked' && <Lock size={15} className="course-path-node-glyph" />}
        {node.state === 'completed' && <Check size={17} strokeWidth={2.5} className="course-path-node-glyph" />}
        {node.state === 'current' && <Play size={15} fill="currentColor" className="course-path-node-glyph" />}
      </div>
      <div className="course-path-meta">
        <div className={`course-path-title ${locked ? 'course-path-title--muted' : ''}`}>
          {node.title}
        </div>
        {stars != null ? (
          <div className="course-path-stars" aria-label={`最好成绩 ${stars} 星`}>
            {Array.from({ length: 5 }, (_, i) => (
              <Star
                key={i}
                size={11}
                className={i < stars ? 'course-path-star course-path-star--filled' : 'course-path-star'}
                aria-hidden
              />
            ))}
          </div>
        ) : null}
        <div className="course-path-kindline">
          <KindIcon kind={node.unit.kind} />
          <span>{chip}</span>
          {node.midProgress ? <span className="course-path-badge">学习中</span> : null}
        </div>
        {isFocus && pathCtaUnitId === node.unit.id ? (
          <span className="course-path-node-cta">继续</span>
        ) : null}
      </div>
    </div>
  )

  if (locked) {
    return (
      <div className="course-path-row" aria-disabled="true">
        {body}
      </div>
    )
  }

  return (
    <div className="course-path-row">
      <Link to={`/course/${node.unit.id}`} className="course-path-link">
        {body}
      </Link>
    </div>
  )
}

/** Kept for tests that still look for the home card entry point name. */
export function CourseHomeCard() {
  return (
    <div>
      <CoursePath />
      <p className="mx-auto mt-3 max-w-lg px-4 text-center text-[11px] text-zinc-400">词句来自 GermanGarden / 沪江《走遍德国》笔记，私人学习</p>
    </div>
  )
}

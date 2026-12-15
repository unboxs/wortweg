import { useState } from 'react'
import { intervalForRetention, TARGET_RETENTION } from '../lib/bank-scheduler'
import { curveMaxDays, curvePath, curvePoints } from '../lib/memory-curve'

const PRESETS = [1, 3, 7, 14, 30, 90] as const
const PLOT = { x: 36, y: 12, w: 272, h: 120 }

export default function MemoryCurve({
  medianS,
  sampleCount,
}: {
  /** 词库真实稳定性的中位数（天）；无数据时只显示预设曲线 */
  medianS?: number
  sampleCount: number
}) {
  const initial = medianS && medianS > 0 ? Math.round(medianS) : 7
  const [selected, setSelected] = useState(initial)
  const maxDays = curveMaxDays(selected)
  const dueDay = intervalForRetention(selected, TARGET_RETENTION)
  const points = curvePoints(selected, maxDays)
  const medianPoints = medianS && Math.round(medianS) !== selected ? curvePoints(medianS, maxDays) : null

  const px = (day: number) => PLOT.x + (day / maxDays) * PLOT.w
  const py = (r: number) => PLOT.y + (1 - r) * PLOT.h

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-sm font-semibold">记忆曲线</p>
        <p className="text-[11px] text-zinc-400 dark:text-zinc-500">
          {sampleCount > 0 ? `基于 ${sampleCount} 个已学词的稳定性` : '按预设稳定性演示'}
        </p>
      </div>
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="稳定性">
        {PRESETS.map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={selected === s}
            onClick={() => setSelected(s)}
            className={`rounded-lg border px-2 py-1 text-[11px] transition ${
              selected === s
                ? 'border-[#58cc02]/60 bg-duo-soft font-bold text-duo'
                : 'border-zinc-200 text-zinc-500 dark:border-white/10 dark:text-zinc-400'
            }`}
          >
            S={s}天
          </button>
        ))}
        {medianS && Math.round(medianS) !== selected ? (
          <button
            type="button"
            onClick={() => setSelected(Math.round(medianS))}
            className="rounded-lg border border-dashed border-zinc-300 px-2 py-1 text-[11px] text-zinc-500 dark:border-white/15 dark:text-zinc-400"
          >
            中位数 {Math.round(medianS)}天
          </button>
        ) : null}
      </div>

      <svg
        viewBox="0 0 320 168"
        className="w-full"
        role="img"
        aria-label={`稳定性 ${selected} 天的遗忘曲线：第 ${dueDay} 天保持率降到 ${Math.round(TARGET_RETENTION * 100)}%，应在那之前复习`}
      >
        {/* 网格：25/50/75% */}
        {[0.25, 0.5, 0.75].map((r) => (
          <g key={r}>
            <line x1={PLOT.x} x2={PLOT.x + PLOT.w} y1={py(r)} y2={py(r)} stroke="currentColor" strokeOpacity="0.12" />
            <text x={PLOT.x - 4} y={py(r) + 3} textAnchor="end" fontSize="8" fill="currentColor" opacity="0.55">
              {Math.round(r * 100)}%
            </text>
          </g>
        ))}
        {/* 目标保持线 90% */}
        <line
          x1={PLOT.x}
          x2={PLOT.x + PLOT.w}
          y1={py(TARGET_RETENTION)}
          y2={py(TARGET_RETENTION)}
          stroke="#58cc02"
          strokeDasharray="4 3"
          strokeOpacity="0.7"
        />
        <text x={PLOT.x + PLOT.w} y={py(TARGET_RETENTION) - 3} textAnchor="end" fontSize="8" fill="#58cc02">
          保持率 {Math.round(TARGET_RETENTION * 100)}%
        </text>
        {/* 基线 */}
        <line x1={PLOT.x} x2={PLOT.x + PLOT.w} y1={PLOT.y + PLOT.h} y2={PLOT.y + PLOT.h} stroke="currentColor" strokeOpacity="0.25" />
        <text x={PLOT.x} y={PLOT.y + PLOT.h + 14} fontSize="8" fill="currentColor" opacity="0.55">
          今天
        </text>
        <text x={PLOT.x + PLOT.w} y={PLOT.y + PLOT.h + 14} textAnchor="end" fontSize="8" fill="currentColor" opacity="0.55">
          {maxDays} 天后
        </text>
        {medianPoints ? (
          <path d={curvePath(medianPoints, PLOT, maxDays)} fill="none" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.5" strokeDasharray="2 3" />
        ) : null}
        <path d={curvePath(points, PLOT, maxDays)} fill="none" stroke="#58cc02" strokeWidth="2.5" strokeLinecap="round" />
        {/* 到期点 */}
        <line
          x1={px(dueDay)}
          x2={px(dueDay)}
          y1={py(TARGET_RETENTION)}
          y2={PLOT.y + PLOT.h}
          stroke="#f59e0b"
          strokeDasharray="2 3"
        />
        <circle cx={px(dueDay)} cy={py(TARGET_RETENTION)} r="4" fill="#f59e0b" stroke="#fff" strokeWidth="1.5" />
        <text x={px(dueDay)} y={PLOT.y + PLOT.h + 14} textAnchor="middle" fontSize="8" fill="#f59e0b">
          第{dueDay}天复习
        </text>
      </svg>

      <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
        稳定性 S={selected} 天的词：曲线降到 {Math.round(TARGET_RETENTION * 100)}% 约在第 {dueDay} 天，
        在那之前复习一次，记忆强度就往上累积；拖得越久想起来越费力，涨幅也越大。
        {medianS ? ` 你词库的中位稳定性约 ${Math.round(medianS)} 天。` : ''}
      </p>
    </div>
  )
}

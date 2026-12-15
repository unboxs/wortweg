import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { curveMaxDays, curvePath, curvePoints, medianOf } from './memory-curve'
import { intervalForRetention } from './bank-scheduler'

describe('memory-curve', () => {
  it('曲线从 100% 单调衰减，S 越大衰减越慢', () => {
    const pts = curvePoints(7, 30)
    expect(pts[0].retention).toBe(1)
    for (let i = 1; i < pts.length; i++) expect(pts[i].retention).toBeLessThan(pts[i - 1].retention)
    const slow = curvePoints(30, 30)
    const mid = pts[Math.floor(pts.length / 2)]
    const slowMid = slow[Math.floor(slow.length / 2)]
    expect(slowMid.retention).toBeGreaterThan(mid.retention)
  })

  it('横轴上限覆盖目标间隔，到期点保持率约 90%', () => {
    const due = intervalForRetention(7)
    expect(curveMaxDays(7)).toBeGreaterThanOrEqual(due)
    expect(curveMaxDays(90)).toBeLessThanOrEqual(180)
    const pts = curvePoints(7, curveMaxDays(7), 600)
    const atDue = pts.reduce((best, p) => (Math.abs(p.day - due) < Math.abs(best.day - due) ? p : best), pts[0])
    expect(atDue.retention).toBeCloseTo(0.9, 1)
  })

  it('curvePath 首点在左上、末点更低；medianOf 正确', () => {
    const d = curvePath(curvePoints(7, 30, 10), { x: 36, y: 12, w: 272, h: 120 }, 30)
    expect(d.startsWith('M36.0,12.0')).toBe(true)
    expect(medianOf([3, 1, 2])).toBe(2)
    expect(medianOf([1, 4])).toBe(2.5)
    expect(medianOf([])).toBeUndefined()
  })

  it('背单词复习区挂载记忆曲线图', () => {
    const panel = readFileSync(
      fileURLToPath(new URL('../components/BankVocabPanel.tsx', import.meta.url)),
      'utf8',
    )
    expect(panel).toContain('<MemoryCurve')
    const comp = readFileSync(
      fileURLToPath(new URL('../components/MemoryCurve.tsx', import.meta.url)),
      'utf8',
    )
    expect(comp).toContain('保持率')
    expect(comp).toContain('天复习')
  })
})

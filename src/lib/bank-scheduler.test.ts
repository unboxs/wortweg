import { describe, expect, it } from 'vitest'
import {
  gradeForAnswer,
  intervalForRetention,
  priorStability,
  recallProbability,
  schedulerModelOf,
  updateStability,
} from './bank-scheduler'

describe('bank-scheduler 稳定性模型', () => {
  it('遗忘曲线：间隔越长保持率越低，目标 90% 时间隔约等于稳定性', () => {
    expect(recallProbability(0, 5)).toBe(1)
    expect(recallProbability(45, 5)).toBeCloseTo(0.5)
    expect(recallProbability(90, 5)).toBeLessThan(0.5)
    expect(intervalForRetention(10)).toBe(10)
    expect(intervalForRetention(1)).toBe(1)
  })

  it('新词先验：长词初始稳定性更低，抽象类再低一档', () => {
    expect(priorStability('Haus')).toBe(1)
    expect(priorStability('Kindergarten')).toBeLessThan(1)
    expect(priorStability('Haus', 'abstrakt')).toBeCloseTo(0.9)
  })

  it('更新：快忘时想起来涨幅更大；吃力答对涨幅小于流利；答错压低稳定性并涨难度', () => {
    const hardRecall = updateStability({ s: 4, d: 5 }, 3, 36, 'Haus') // R≈0.5
    const easyRecall = updateStability({ s: 4, d: 5 }, 3, 0, 'Haus') // R=1
    expect(hardRecall.s).toBeGreaterThan(easyRecall.s)

    const effortful = updateStability({ s: 4, d: 5 }, 2, 4, 'Haus')
    const fluent = updateStability({ s: 4, d: 5 }, 3, 4, 'Haus')
    expect(effortful.s).toBeLessThan(fluent.s)

    const failed = updateStability({ s: 8, d: 5 }, 1, 8, 'Haus')
    expect(failed.s).toBe(2)
    expect(failed.d).toBe(6.5)
  })

  it('grade 映射与模型名兜底', () => {
    expect(gradeForAnswer('fail', 1)).toBe(1)
    expect(gradeForAnswer('effortful', 2)).toBe(2)
    expect(gradeForAnswer('fluent', 0.5)).toBe(4)
    expect(gradeForAnswer('fluent', 1.2)).toBe(3)
    expect(schedulerModelOf(undefined)).toBe('ladder')
    expect(schedulerModelOf('stability')).toBe('stability')
    expect(schedulerModelOf('shadow')).toBe('shadow')
  })
})

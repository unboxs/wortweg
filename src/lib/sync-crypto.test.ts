import { describe, expect, it } from 'vitest'
import {
  decryptSnapshot,
  encryptSnapshot,
  generateSyncCode,
  normalizeSyncCode,
  syncCodeId,
} from './sync-crypto'

describe('sync-crypto 同步码与端到端加密', () => {
  it('生成的码分组成块、字符集易读（无 0/O/1/I）', () => {
    const code = generateSyncCode()
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{5}(-[A-HJ-NP-Z2-9]{5}){3}$/)
    expect(generateSyncCode()).not.toBe(code)
  })

  it('归一化容忍空格、连字符与小写', () => {
    expect(normalizeSyncCode(' abcd-efgh ')).toBe('ABCDEFGH')
    expect(normalizeSyncCode('ABCDEFGH')).toBe(normalizeSyncCode('abcd efgh'))
  })

  it('存储 id 由码哈希而来且确定', async () => {
    const a = await syncCodeId('ABCDE-FGHJK')
    expect(a).toMatch(/^[a-f0-9]{64}$/)
    expect(await syncCodeId('abcde fghjk')).toBe(a)
    expect(await syncCodeId('ABCDE-FGHJL')).not.toBe(a)
  })

  it('加密往返成功，换错码解密失败', async () => {
    const code = generateSyncCode()
    const data = { v: 1, exportedAt: '2026-12-21T00:00:00.000Z', entries: { 'wortweg-storage': '{"state":1}' } }
    const payload = await encryptSnapshot(code, data)
    expect(payload.v).toBe(1)
    expect(payload.ct.length).toBeGreaterThan(0)
    expect(await decryptSnapshot(code, payload)).toEqual(data)
    await expect(decryptSnapshot(generateSyncCode(), payload)).rejects.toThrow()
  })

  it('同一数据两次加密密文不同（随机 iv）', async () => {
    const code = generateSyncCode()
    const a = await encryptSnapshot(code, { x: 1 })
    const b = await encryptSnapshot(code, { x: 1 })
    expect(a.iv).not.toBe(b.iv)
    expect(a.ct).not.toBe(b.ct)
  })
})

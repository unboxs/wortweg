import { describe, expect, it, vi } from 'vitest'
import { listenErrorCode, listenOnce } from './listen'

describe('listenErrorCode', () => {
  it('读取 Capacitor 风格的 code 字段', () => {
    expect(listenErrorCode({ code: 'denied', message: '需要权限' })).toBe('denied')
  })

  it('也可以从 Error.message 读取', () => {
    expect(listenErrorCode(new Error('no_speech'))).toBe('no_speech')
  })

  it('未知错误不伪装成 failed', () => {
    expect(listenErrorCode(new Error('load failed'))).toBe('unknown')
  })
})

describe('listenOnce', () => {
  it('原生壳里调用本地插件并返回识别文本', async () => {
    const startNative = vi.fn().mockResolvedValue({ transcript: 'Zug' })
    const listenWeb = vi.fn()
    const out = await listenOnce({ isNative: () => true, startNative, listenWeb })
    expect(startNative).toHaveBeenCalledTimes(1)
    expect(startNative).toHaveBeenCalledWith({ locale: 'de-DE' })
    expect(listenWeb).not.toHaveBeenCalled()
    expect(out).toEqual({ transcript: 'Zug', source: 'native' })
  })

  it('非原生环境不调用插件，改走网页识别', async () => {
    const startNative = vi.fn()
    const listenWeb = vi.fn().mockResolvedValue('Zug')
    const out = await listenOnce({ isNative: () => false, startNative, listenWeb })
    expect(startNative).not.toHaveBeenCalled()
    expect(out).toEqual({ transcript: 'Zug', source: 'web' })
  })

  it('插件拒绝权限时把错误码透传出去，不退回网页识别', async () => {
    const startNative = vi.fn().mockRejectedValue({ code: 'denied', message: '需要权限' })
    const listenWeb = vi.fn()
    await expect(listenOnce({ isNative: () => true, startNative, listenWeb })).rejects.toThrow('denied')
    expect(listenWeb).not.toHaveBeenCalled()
  })

  it('插件没听到内容时透传 no_speech', async () => {
    const startNative = vi.fn().mockResolvedValue({ transcript: '  ' })
    const listenWeb = vi.fn()
    await expect(listenOnce({ isNative: () => true, startNative, listenWeb })).rejects.toThrow('no_speech')
    expect(listenWeb).not.toHaveBeenCalled()
  })

  it('插件识别失败时把 failed 透传出去，不退回网页识别', async () => {
    const startNative = vi.fn().mockRejectedValue({ code: 'failed', message: '这次识别没成功' })
    const listenWeb = vi.fn()
    await expect(listenOnce({ isNative: () => true, startNative, listenWeb })).rejects.toThrow('failed')
    expect(listenWeb).not.toHaveBeenCalled()
  })

  it('插件缺失时退回网页识别', async () => {
    const startNative = vi.fn().mockRejectedValue(new Error('load failed'))
    const listenWeb = vi.fn().mockResolvedValue('Bahn')
    const out = await listenOnce({ isNative: () => true, startNative, listenWeb })
    expect(out).toEqual({ transcript: 'Bahn', source: 'web' })
  })
})

import { afterEach, describe, expect, it } from 'vitest'
import {
  interpretPermissionState,
  readCachedMicPermission,
  rememberMicPermission,
  resetMicPermissionCache,
  shouldPromptForMicrophone,
  shouldSkipMicRequest,
  shouldStartMicWithoutPrompt,
  syncMicPermissionFromNavigator,
} from './shadow-mic'

afterEach(() => {
  resetMicPermissionCache()
})

describe('microphone permission reuse', () => {
  it('已授权时不再走会弹窗的申请', () => {
    rememberMicPermission('granted')
    expect(shouldPromptForMicrophone()).toBe(false)
    expect(shouldStartMicWithoutPrompt()).toBe(true)
    expect(shouldSkipMicRequest()).toBe(false)
  })

  it('已拒绝时不要再打授权框', () => {
    rememberMicPermission('denied')
    expect(shouldPromptForMicrophone()).toBe(false)
    expect(shouldSkipMicRequest()).toBe(true)
    expect(shouldStartMicWithoutPrompt()).toBe(false)
  })

  it('尚未决定时，只在这次用户手势里申请', () => {
    expect(readCachedMicPermission()).toBe('unknown')
    expect(shouldPromptForMicrophone('prompt')).toBe(true)
    expect(shouldPromptForMicrophone('unknown')).toBe(true)
  })

  it('interpretPermissionState 只接受标准三态', () => {
    expect(interpretPermissionState('granted')).toBe('granted')
    expect(interpretPermissionState('denied')).toBe('denied')
    expect(interpretPermissionState('prompt')).toBe('prompt')
    expect(interpretPermissionState('prompt-with-rerequest')).toBe('unknown')
    expect(interpretPermissionState(undefined)).toBe('unknown')
  })

  it('查询授权只更新缓存，不会当成一次申请', async () => {
    const state = await syncMicPermissionFromNavigator(async () => ({ state: 'granted' }))
    expect(state).toBe('granted')
    expect(readCachedMicPermission()).toBe('granted')
    expect(shouldPromptForMicrophone()).toBe(false)
  })
})

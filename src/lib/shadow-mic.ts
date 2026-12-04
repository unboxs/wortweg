/**
 * 跟读麦克风权限：只在用户点「开始聆听」的手势里申请。
 * 授权成功后记住同源授权，下次不再走会弹窗的申请。
 * 被拒绝后不要自动连打；只有用户再次点按钮才再试。
 * 不要为了免弹窗而把麦克风一直开着。
 */

export type MicPermission = 'granted' | 'denied' | 'prompt' | 'unknown'

let cached: MicPermission = 'unknown'

export function readCachedMicPermission(): MicPermission {
  return cached
}

export function rememberMicPermission(state: MicPermission): void {
  cached = state
}

export function resetMicPermissionCache(): void {
  cached = 'unknown'
}

export function interpretPermissionState(state: string | undefined | null): MicPermission {
  if (state === 'granted' || state === 'denied' || state === 'prompt') return state
  return 'unknown'
}

/**
 * 是否要调用会弹出系统授权框的 API（getUserMedia / SpeechRecognition.start）。
 * 已授权：不必再申请（识别直接 start，录音可静默拿流）。
 * 已拒绝：不要再打授权框。
 * prompt / unknown：只在这次点击手势里申请。
 */
export function shouldPromptForMicrophone(permission: MicPermission = cached): boolean {
  if (permission === 'granted' || permission === 'denied') return false
  return true
}

export function shouldStartMicWithoutPrompt(permission: MicPermission = cached): boolean {
  return permission === 'granted'
}

export function shouldSkipMicRequest(permission: MicPermission = cached): boolean {
  return permission === 'denied'
}

/** 打开弹层时可查询当前授权（这不会弹窗），给下一次点击用。不要在查询回调里再 start。 */
export async function syncMicPermissionFromNavigator(
  query?: (name: 'microphone') => Promise<{ state: string }>,
): Promise<MicPermission> {
  if (!query) return cached
  try {
    const result = await query('microphone')
    const state = interpretPermissionState(result?.state)
    if (state !== 'unknown') cached = state
    return cached
  } catch {
    return cached
  }
}

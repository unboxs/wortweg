// 麦克风/识别生命周期：纯函数，无 DOM
// 目标：用户不点开始就不采集；关面板/停止/离开卡片/切词/换路由/卸载时，识别器与轨道全部停止

export interface RecogLike {
  start?: () => void
  stop?: () => void
  abort?: () => void
  onresult: unknown
  onerror: unknown
  onend: unknown
}

export interface RecorderLike {
  state: string
  stop: () => void
  stream?: { getTracks: () => Array<{ stop: () => void }> }
}

type StreamLike = { getTracks: () => Array<{ stop: () => void }> }

// 停掉全部轨道；单轨失败不影响其余
export function stopTracks(stream: StreamLike | null | undefined): void {
  if (!stream) return
  for (const track of stream.getTracks()) {
    try {
      track.stop()
    } catch {
      // 忽略：轨道可能已停止
    }
  }
}

// 先清回调再 abort/stop，防止 onend/onerror 把监听重新拉起。
// 已经自然结束的识别器不要再 abort，否则有的浏览器下一次 start 会立刻 aborted 且没有结果。
export function stopRecognizer(recog: RecogLike | null | undefined, opts?: { running?: boolean }): void {
  if (!recog) return
  recog.onresult = null
  recog.onerror = null
  recog.onend = null
  if (opts?.running === false) return
  try {
    recog.abort?.()
  } catch {
    // 忽略：识别器可能已停止
  }
  try {
    recog.stop?.()
  } catch {
    // 忽略
  }
}

// 录音器：未停止先 stop；无论结果，轨道必须停
export function stopRecorder(rec: RecorderLike | null | undefined, extraStream?: StreamLike | null): void {
  if (rec && rec.state !== 'inactive') {
    try {
      rec.stop()
    } catch {
      // 忽略：可能已停止
    }
  }
  stopTracks(rec?.stream)
  stopTracks(extraStream)
}

// 会话标识变化即重置（同德语不同卡片也算新会话）
export function shouldResetShadowSession(prevKey: string, nextKey: string): boolean {
  return prevKey !== nextKey
}

export interface ShadowCaptureHandles {
  recog?: RecogLike | null
  recorder?: RecorderLike | null
  stream?: StreamLike | null
}

/**
 * 弹层一关就同步停麦：立刻 abort/stop 识别器、停掉录音器和全部轨道。
 * 先清 onend，不等识别器自己结束。
 */
export function stopShadowCaptureNow(handles: ShadowCaptureHandles & { running?: boolean }): {
  waitedForOnEnd: false
} {
  stopRecognizer(handles.recog, { running: handles.running })
  stopRecorder(handles.recorder, handles.stream)
  return { waitedForOnEnd: false }
}

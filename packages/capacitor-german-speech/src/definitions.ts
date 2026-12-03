export interface GermanSpeechResult {
  /** 系统最终听到的德语文本（可能为空字符串）。 */
  transcript: string
}

/**
 * 错误码（Capacitor reject 的 code）：
 * - denied        用户拒绝了麦克风或语音识别权限
 * - unavailable   这台设备不支持系统语音识别，或当前不可用
 * - no_speech     没听到内容
 * - failed        识别过程出错
 */
export interface GermanSpeechPlugin {
  /** 开始一次德语（de-DE）跟读识别，听到一句话后自动结束。 */
  start(options?: { locale?: string }): Promise<GermanSpeechResult>
  /** 提前结束本次识别，最终结果仍通过 start() 的 Promise 返回。 */
  stop(): Promise<{ ok: boolean }>
}

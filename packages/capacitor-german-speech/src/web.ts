import { WebPlugin } from '@capacitor/core'
import type { GermanSpeechPlugin, GermanSpeechResult } from './definitions'

/** 浏览器里这个插件不可用；网页跟读走 Web Speech API。 */
export class GermanSpeechWeb extends WebPlugin implements GermanSpeechPlugin {
  async start(_options?: { locale?: string }): Promise<GermanSpeechResult> {
    throw this.unavailable('GermanSpeech 只在 iOS App 里可用')
  }

  async stop(): Promise<{ ok: boolean }> {
    throw this.unavailable('GermanSpeech 只在 iOS App 里可用')
  }
}

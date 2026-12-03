import { registerPlugin } from '@capacitor/core'
import type { GermanSpeechPlugin } from './definitions'

export type { GermanSpeechPlugin, GermanSpeechResult } from './definitions'

export const GermanSpeech = registerPlugin<GermanSpeechPlugin>('GermanSpeech', {
  web: () => import('./web').then((m) => new m.GermanSpeechWeb()),
})

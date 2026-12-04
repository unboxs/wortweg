// 有牌组原声时自动朗读和手动重听都走原声。没有文件才交给系统 / 在线 TTS。

import type { DeckPlayEnd } from './apkg/playback'

export interface DeckAudioRef {
  sourceDeckId?: string
  audioName?: string
}

let followup = 0

/** 新的朗读开始时调用。进行中的「词读完再播例句」会就此停住。 */
export function interruptSpeech(): number {
  followup += 1
  return followup
}

export function speechTicket(): number {
  return followup
}

export interface SpeechPlan {
  text: string
  rate: number
  /** 教学卡：同一段原声接着慢放。抄写页不设这项，慢速是另一次播放。 */
  thenSlow?: number
  deck?: { deckId: string; name: string }
}

export function attachedAudio(entry: DeckAudioRef | null | undefined): { deckId: string; name: string } | null {
  const deckId = entry?.sourceDeckId?.trim()
  const name = entry?.audioName?.trim()
  if (!deckId || !name) return null
  return { deckId, name }
}

function positiveRate(rate: number | undefined): number | undefined {
  if (rate == null || !Number.isFinite(rate) || rate <= 0) return undefined
  return rate
}

/** 空文本不播放。有原声文件名就标成 deck，调用方失败时再回落 TTS。 */
export function speechPlan(
  entry: DeckAudioRef & { german: string },
  rate: number,
  thenSlow?: number,
): SpeechPlan | null {
  const text = entry.german.trim()
  if (!text) return null
  const plan: SpeechPlan = { text, rate }
  const deck = attachedAudio(entry)
  if (deck) plan.deck = deck
  const slow = positiveRate(thenSlow)
  if (slow != null) plan.thenSlow = slow
  return plan
}

/**
 * 先播牌组文件。missing / error 时整段回落 TTS（教学卡仍是常速再慢速）。
 * 常速已经播完、只有慢速失败时，只把慢速这一遍交给 TTS。
 * stopped / blocked 不再补 TTS：被打断或被自动播放策略拦住时保持安静，让界面清掉播放态。
 */
export async function runSpeechPlan(
  plan: SpeechPlan,
  deps: {
    playDeck: (deckId: string, name: string, rate: number, opts?: { thenSlow?: number }) => Promise<DeckPlayEnd>
    speakText: (text: string, rate: number, thenSlow: boolean) => Promise<void>
    stopDeck?: () => void
  },
): Promise<DeckPlayEnd | 'tts'> {
  if (plan.deck) {
    let end: DeckPlayEnd
    try {
      end = await deps.playDeck(
        plan.deck.deckId,
        plan.deck.name,
        plan.rate,
        plan.thenSlow != null ? { thenSlow: plan.thenSlow } : undefined,
      )
    } catch {
      end = 'error'
    }
    if (end === 'ended' || end === 'stopped' || end === 'blocked') return end
    if (end === 'slow-failed' && plan.thenSlow != null) {
      await deps.speakText(plan.text, plan.thenSlow, false)
      return 'tts'
    }
  } else {
    deps.stopDeck?.()
  }
  await deps.speakText(plan.text, plan.rate, plan.thenSlow != null)
  return 'tts'
}

/** 例句上已有的牌组音频，最多三句。没有文件名的句子不补。 */
export function exampleClips(examples: { audioName?: string }[] | undefined, deckId?: string): string[] {
  if (!deckId?.trim()) return []
  const names: string[] = []
  for (const example of examples ?? []) {
    const name = example.audioName?.trim()
    if (!name) continue
    names.push(name)
    if (names.length === 3) break
  }
  return names
}

/**
 * 按顺序播放例句原声。缺文件或播放失败就跳过这一句，不合成。
 * stopped 或票据变了就停下，不再播后面的句子。
 */
export async function playExampleClips(
  deckId: string,
  names: string[],
  rate: number,
  play: (deckId: string, name: string, rate: number) => Promise<DeckPlayEnd>,
  stillCurrent: () => boolean,
  onClip?: (name: string | null) => void,
): Promise<void> {
  try {
    for (const name of names) {
      if (!stillCurrent()) return
      onClip?.(name)
      const end = await play(deckId, name, rate)
      if (end === 'stopped' || !stillCurrent()) return
    }
  } finally {
    onClip?.(null)
  }
}

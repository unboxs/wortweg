import { useCallback, useEffect, useState } from 'react'
import { useStore } from '../store'
import { playDeckAudio, stopDeckAudio } from '../lib/apkg/playback'
import { exampleClips, interruptSpeech, playExampleClips, runSpeechPlan, speechPlan, speechTicket } from '../lib/deck-speech'
import { clearPlayingExample, setPlayingExample } from '../lib/example-playback'
import {
  germanVoices,
  initVoices,
  isMobileSpeechDevice,
  readTtsStatus,
  speak as say,
  stopSpeaking,
  TTS_STATUS_EVENT,
  ttsSupported,
  type TtsStatus,
} from '../lib/tts'

export interface SpokenEntry {
  german: string
  sourceDeckId?: string
  audioName?: string
  examples?: { audioName?: string }[]
}

/** 朗读 hook：读不出来时 ttsStatus 会变成 silent。有牌组原声时优先播原声。 */
export function useSpeech() {
  const voiceURI = useStore((s) => s.settings.voiceURI)
  const rate = useStore((s) => s.settings.rate)
  const [busy, setBusy] = useState(false)
  const [ttsStatus, setTtsStatus] = useState<TtsStatus>(() => readTtsStatus())

  useEffect(() => {
    const onStatus = (event: Event) => setTtsStatus((event as CustomEvent<TtsStatus>).detail)
    window.addEventListener(TTS_STATUS_EVENT, onStatus)
    return () => window.removeEventListener(TTS_STATUS_EVENT, onStatus)
  }, [])

  const speakText = useCallback(
    (text: string, playRate: number, thenSlow: boolean) => say(text, { rate: playRate, voiceURI, thenSlow }),
    [voiceURI],
  )

  const speak = useCallback(
    async (text: string, r?: number) => {
      const ticket = interruptSpeech()
    clearPlayingExample()
      stopDeckAudio()
      if (!text.trim()) return
      setBusy(true)
      try {
        await say(text, { rate: r ?? rate, voiceURI })
      } finally {
        if (speechTicket() === ticket) setBusy(false)
      }
    },
    [rate, voiceURI],
  )

  /** 学习卡自动朗读：常速一遍，再用同一段音频慢速一遍。 */
  const speakLesson = useCallback(
    async (text: string) => {
      const ticket = interruptSpeech()
      clearPlayingExample()
      stopDeckAudio()
      if (!text.trim()) return
      setBusy(true)
      try {
        await say(text, { rate, voiceURI, thenSlow: true })
      } finally {
        if (speechTicket() === ticket) setBusy(false)
      }
    },
    [rate, voiceURI],
  )

  const playPlan = useCallback(
    async (entry: SpokenEntry, playRate: number, thenSlow?: number) => {
      const plan = speechPlan(entry, playRate, thenSlow)
      if (!plan) return
      try {
        await runSpeechPlan(plan, {
          playDeck: playDeckAudio,
          stopDeck: stopDeckAudio,
          speakText,
        })
      } catch {
        // 播放中途出错也要结束。抄写页在这句返回之后才翻到下一个词。
      }
    },
    [speakText],
  )

  const playExamples = useCallback(async (entry: SpokenEntry, ticket: number) => {
    const deckId = entry.sourceDeckId?.trim()
    const names = exampleClips(entry.examples, deckId)
    if (!deckId || names.length === 0) return
    await playExampleClips(
      deckId,
      names,
      useStore.getState().settings.rate,
      playDeckAudio,
      () => speechTicket() === ticket,
      (name) => {
        if (name) setPlayingExample({ deckId, audioName: name })
        else clearPlayingExample()
      },
    )
  }, [])

  const speakEntry = useCallback(
    async (entry: SpokenEntry, r?: number) => {
      const ticket = interruptSpeech()
      clearPlayingExample()
      setBusy(true)
      try {
        await playPlan(entry, r ?? useStore.getState().settings.rate)
      } finally {
        if (speechTicket() === ticket) setBusy(false)
      }
    },
    [playPlan],
  )

  /** 词读一遍，再按顺序播已有的例句原声。没有例句音频就跳过，不合成。 */
  const speakEntryWithExamples = useCallback(
    async (entry: SpokenEntry) => {
      const ticket = interruptSpeech()
      clearPlayingExample()
      setBusy(true)
      try {
        await playPlan(entry, useStore.getState().settings.rate)
        if (speechTicket() !== ticket) return
        await playExamples(entry, ticket)
      } finally {
        if (speechTicket() === ticket) setBusy(false)
      }
    },
    [playExamples, playPlan],
  )

  /** 教学卡：词先常速再慢速，然后播放例句原声。没有原声的例句保持安静。 */
  const speakEntryLesson = useCallback(
    async (entry: SpokenEntry) => {
      const ticket = interruptSpeech()
      clearPlayingExample()
      setBusy(true)
      try {
        const settings = useStore.getState().settings
        await playPlan(entry, settings.rate, settings.slowRate)
        if (speechTicket() !== ticket) return
        await playExamples(entry, ticket)
      } finally {
        if (speechTicket() === ticket) setBusy(false)
      }
    },
    [playExamples, playPlan],
  )

  const speakExample = useCallback(async (deckId: string, name: string) => {
    const file = name.trim()
    const id = deckId.trim()
    if (!file || !id) return
    const ticket = interruptSpeech()
      clearPlayingExample()
    setBusy(true)
    setPlayingExample({ deckId: id, audioName: file })
    try {
      await playDeckAudio(id, file, useStore.getState().settings.rate)
    } catch {
      // 例句没有可用文件时保持安静，不改用 TTS。
    } finally {
      if (speechTicket() === ticket) {
        clearPlayingExample()
        setBusy(false)
      }
    }
  }, [])

  const stop = useCallback(() => {
    interruptSpeech()
    stopDeckAudio()
    stopSpeaking()
    clearPlayingExample()
  }, [])

  return {
    speak,
    speakLesson,
    speakEntry,
    speakEntryWithExamples,
    speakEntryLesson,
    speakExample,
    stop,
    supported: ttsSupported() || isMobileSpeechDevice(),
    busy,
    ttsStatus,
  }
}

/** 语音列表 hook（设置页选择德语语音用） */
export function useGermanVoices() {
  const [voices, setVoices] = useState(() => germanVoices())
  useEffect(() => {
    initVoices(() => setVoices(germanVoices()))
    setVoices(germanVoices())
  }, [])
  return voices
}

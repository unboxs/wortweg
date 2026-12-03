import { useCallback, useEffect, useState } from 'react'
import { useStore } from '../store'
import { playDeckAudio, stopDeckAudio, type DeckPlayEnd } from '../lib/apkg/playback'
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

  const speak = useCallback(
    async (text: string, r?: number) => {
      stopDeckAudio()
      if (!text.trim()) return
      setBusy(true)
      try {
        await say(text, { rate: r ?? rate, voiceURI })
      } finally {
        setBusy(false)
      }
    },
    [rate, voiceURI],
  )

  /** 学习卡自动朗读：常速一遍，再用同一段音频慢速一遍。 */
  const speakLesson = useCallback(
    async (text: string) => {
      stopDeckAudio()
      if (!text.trim()) return
      setBusy(true)
      try {
        await say(text, { rate, voiceURI, thenSlow: true })
      } finally {
        setBusy(false)
      }
    },
    [rate, voiceURI],
  )

  const speakEntry = useCallback(
    async (entry: SpokenEntry, r?: number) => {
      if (entry.sourceDeckId && entry.audioName) {
        setBusy(true)
        let end: DeckPlayEnd = 'missing'
        try {
          end = await playDeckAudio(entry.sourceDeckId, entry.audioName, r ?? 1)
        } finally {
          setBusy(false)
        }
        if (end === 'ended' || end === 'stopped') return
      }
      await speak(entry.german, r)
    },
    [speak],
  )

  const speakEntryLesson = useCallback(
    async (entry: SpokenEntry) => {
      if (entry.sourceDeckId && entry.audioName) {
        setBusy(true)
        try {
          const end = await playDeckAudio(entry.sourceDeckId, entry.audioName, 1)
          if (end === 'stopped') return
          if (end === 'ended') {
            await playDeckAudio(entry.sourceDeckId, entry.audioName, useStore.getState().settings.slowRate)
            return
          }
        } finally {
          setBusy(false)
        }
      }
      await speakLesson(entry.german)
    },
    [speakLesson],
  )

  const stop = useCallback(() => {
    stopDeckAudio()
    stopSpeaking()
  }, [])

  return {
    speak,
    speakLesson,
    speakEntry,
    speakEntryLesson,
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

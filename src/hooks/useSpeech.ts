import { useCallback, useEffect, useState } from 'react'
import { useStore } from '../store'
import { playDeckAudio, stopDeckAudio, type DeckPlayPhase } from '../lib/apkg/playback'
import { exampleClips, interruptSpeech, playExampleClips, runSpeechPlan, speechPlan, speechTicket } from '../lib/deck-speech'
import { clearPlayingExample, setPlayingExample } from '../lib/example-playback'
import {
  clearSpeechUi,
  readSpeechUi,
  setSpeechUi,
  subscribeSpeechUi,
  type AudioUiPhase,
  type AudioUiState,
} from '../lib/teach-playback-ui'
import { isSlowPlaybackRate, speechPhaseForPass } from '../lib/tts-play-ui'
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
  const [speechUi, setSpeechUiState] = useState<AudioUiState>(() => readSpeechUi())
  const [ttsStatus, setTtsStatus] = useState<TtsStatus>(() => readTtsStatus())

  useEffect(() => {
    const onStatus = (event: Event) => setTtsStatus((event as CustomEvent<TtsStatus>).detail)
    window.addEventListener(TTS_STATUS_EVENT, onStatus)
    return () => window.removeEventListener(TTS_STATUS_EVENT, onStatus)
  }, [])

  useEffect(() => subscribeSpeechUi(() => setSpeechUiState(readSpeechUi())), [])

  const beginUi = (phase: AudioUiPhase) => {
    setBusy(true)
    setSpeechUi({ mode: 'loading', phase })
  }

  const endUi = (ticket: number) => {
    if (speechTicket() !== ticket) return
    setBusy(false)
    clearSpeechUi()
  }

  const playDeckTracked = (phase: AudioUiPhase) =>
    (deckId: string, name: string, rate: number, opts?: { thenSlow?: number }) =>
      playDeckAudio(deckId, name, rate, {
        ...opts,
        onLoading: () => setSpeechUi({ mode: 'loading', phase: phase === 'example' ? 'example' : phase === 'slow' ? 'slow' : 'normal' }),
        onPlaying: (pass: DeckPlayPhase) => {
          const next: AudioUiPhase = phase === 'example' ? 'example' : phase === 'slow' ? 'slow' : pass
          setSpeechUi({ mode: 'playing', phase: next })
        },
      })

  const speakText = useCallback(
    (text: string, playRate: number, thenSlow: boolean, phase: AudioUiPhase = 'normal') =>
      say(text, {
        rate: playRate,
        voiceURI,
        thenSlow,
        onLoading: () => setSpeechUi({ mode: 'loading', phase: thenSlow ? 'normal' : phase }),
        onPlaying: (pass) => setSpeechUi({ mode: 'playing', phase: speechPhaseForPass({ entryPhase: phase, pass }) }),
      }),
    [voiceURI],
  )

  const speak = useCallback(
    async (text: string, r?: number) => {
      const ticket = interruptSpeech()
    clearPlayingExample()
      stopDeckAudio()
      if (!text.trim()) return
      beginUi('normal')
      try {
        await say(text, {
          rate: r ?? rate,
          voiceURI,
          onLoading: () => setSpeechUi({ mode: 'loading', phase: isSlowPlaybackRate(r ?? rate, useStore.getState().settings.slowRate) ? 'slow' : 'normal' }),
          onPlaying: (pass) =>
            setSpeechUi({
              mode: 'playing',
              phase: speechPhaseForPass({
                entryPhase: isSlowPlaybackRate(r ?? rate, useStore.getState().settings.slowRate) ? 'slow' : 'normal',
                pass,
              }),
            }),
        })
      } finally {
        endUi(ticket)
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
      beginUi('normal')
      try {
        await say(text, {
          rate,
          voiceURI,
          thenSlow: true,
          onLoading: () => setSpeechUi({ mode: 'loading', phase: 'normal' }),
          onPlaying: (pass) => setSpeechUi({ mode: 'playing', phase: speechPhaseForPass({ entryPhase: 'normal', pass }) }),
        })
      } finally {
        endUi(ticket)
      }
    },
    [rate, voiceURI],
  )

  const playPlan = useCallback(
    async (entry: SpokenEntry, playRate: number, thenSlow?: number, phase: AudioUiPhase = 'normal') => {
      const plan = speechPlan(entry, playRate, thenSlow)
      if (!plan) return 'empty' as const
      try {
        const end = await runSpeechPlan(plan, {
          playDeck: playDeckTracked(phase),
          stopDeck: stopDeckAudio,
          speakText: async (text, rate, slow) => {
            await speakText(text, rate, slow, phase)
          },
        })
        if (end === 'blocked') return 'blocked' as const
        if (end === 'stopped') return 'stopped' as const
        return 'played' as const
      } catch {
        // 播放中途出错也要结束。抄写页在这句返回之后才翻到下一个词。
        return 'error' as const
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
      playDeckTracked('example'),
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
      const settings = useStore.getState().settings
      const phase: AudioUiPhase = isSlowPlaybackRate(r, settings.slowRate) ? 'slow' : 'normal'
      beginUi(phase)
      try {
        await playPlan(entry, r ?? settings.rate, undefined, phase)
      } finally {
        endUi(ticket)
      }
    },
    [playPlan],
  )

  /** 词读一遍，再按顺序播已有的例句原声。没有例句音频就跳过，不合成。 */
  const speakEntryWithExamples = useCallback(
    async (entry: SpokenEntry) => {
      const ticket = interruptSpeech()
      clearPlayingExample()
      beginUi('normal')
      try {
        const result = await playPlan(entry, useStore.getState().settings.rate, undefined, 'normal')
        if (speechTicket() !== ticket) return
        if (result === 'blocked') return
        await playExamples(entry, ticket)
      } finally {
        endUi(ticket)
      }
    },
    [playExamples, playPlan],
  )

  /** 教学卡：词先常速再慢速，然后播放例句原声。没有原声的例句保持安静。 */
  const speakEntryLesson = useCallback(
    async (entry: SpokenEntry) => {
      const ticket = interruptSpeech()
      clearPlayingExample()
      beginUi('normal')
      try {
        const settings = useStore.getState().settings
        const result = await playPlan(entry, settings.rate, settings.slowRate, 'normal')
        if (speechTicket() !== ticket) return result === 'blocked' ? result : 'stopped'
        if (result === 'blocked') return result
        await playExamples(entry, ticket)
        return result
      } finally {
        endUi(ticket)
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
    beginUi('example')
    setPlayingExample({ deckId: id, audioName: file })
    try {
      await playDeckAudio(id, file, useStore.getState().settings.rate, {
        onLoading: () => setSpeechUi({ mode: 'loading', phase: 'example' }),
        onPlaying: () => setSpeechUi({ mode: 'playing', phase: 'example' }),
      })
    } catch {
      // 例句没有可用文件时保持安静，不改用 TTS。
    } finally {
      if (speechTicket() === ticket) {
        clearPlayingExample()
        endUi(ticket)
      }
    }
  }, [])

  const stop = useCallback(() => {
    interruptSpeech()
    stopDeckAudio()
    stopSpeaking()
    clearPlayingExample()
    setBusy(false)
    clearSpeechUi()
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
    speechUi,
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

import { describe, expect, it, vi } from 'vitest'
import { copyAutoCue } from './copy-playback'
import { exampleClips, playExampleClips, runSpeechPlan, speechPlan } from './deck-speech'

const haus = { german: ' das Haus ', sourceDeckId: 'deck-1', audioName: ' haus.mp3 ' }

describe('autoplay uses deck audio', () => {
  it('plans a lesson as one file at the normal rate then the slow rate', () => {
    expect(speechPlan(haus, 1, 0.6)).toEqual({
      text: 'das Haus',
      rate: 1,
      thenSlow: 0.6,
      deck: { deckId: 'deck-1', name: 'haus.mp3' },
    })
    expect(speechPlan({ german: 'Haus', sourceDeckId: 'deck-1' }, 1.1, 0.4)).toEqual({
      text: 'Haus',
      rate: 1.1,
      thenSlow: 0.4,
    })
    expect(speechPlan({ german: '   ' }, 1, 0.6)).toBeNull()
  })

  it('plays the deck file and does not call TTS when that play finishes', async () => {
    const playDeck = vi.fn(async () => 'ended' as const)
    const speakText = vi.fn(async () => {})
    await runSpeechPlan(speechPlan(haus, 1, 0.6)!, {
      playDeck,
      speakText,
    })
    expect(playDeck).toHaveBeenCalledWith('deck-1', 'haus.mp3', 1, { thenSlow: 0.6 })
    expect(speakText).not.toHaveBeenCalled()
  })

  it('keeps the TTS two-speed path when the note has no deck audio', async () => {
    const playDeck = vi.fn()
    const speakText = vi.fn(async () => {})
    const stopDeck = vi.fn()
    await runSpeechPlan(speechPlan({ german: 'Haus' }, 1, 0.6)!, { playDeck, speakText, stopDeck })
    expect(playDeck).not.toHaveBeenCalled()
    expect(stopDeck).toHaveBeenCalledOnce()
    expect(speakText).toHaveBeenCalledWith('Haus', 1, true)
  })

  it('falls back to TTS when the deck file is missing or will not play', async () => {
    const speakText = vi.fn(async () => {})
    await runSpeechPlan(speechPlan(haus, 1, 0.6)!, {
      playDeck: async () => 'missing',
      speakText,
    })
    expect(speakText).toHaveBeenCalledWith('das Haus', 1, true)

    speakText.mockClear()
    await runSpeechPlan(speechPlan(haus, 0.9, 0.5)!, {
      playDeck: async () => {
        throw new Error('blocked')
      },
      speakText,
    })
    expect(speakText).toHaveBeenCalledWith('das Haus', 0.9, true)
  })

  it('only synthesizes the slow pass when the normal deck play already finished', async () => {
    const speakText = vi.fn(async () => {})
    await runSpeechPlan(speechPlan(haus, 1, 0.6)!, {
      playDeck: async () => 'slow-failed',
      speakText,
    })
    expect(speakText).toHaveBeenCalledWith('das Haus', 0.6, false)
  })

  it('does not start TTS when playback is stopped or skipped', async () => {
    const speakText = vi.fn(async () => {})
    await runSpeechPlan(speechPlan(haus, 1, 0.6)!, {
      playDeck: async () => 'stopped',
      speakText,
    })
    expect(speakText).not.toHaveBeenCalled()
  })

  it('does not start TTS when deck play is blocked by the browser', async () => {
    const speakText = vi.fn(async () => {})
    await runSpeechPlan(speechPlan(haus, 1, 0.6)!, {
      playDeck: async () => 'blocked',
      speakText,
    })
    expect(speakText).not.toHaveBeenCalled()
  })

  it('plays one deck pass at the requested rate for a single replay', async () => {
    const playDeck = vi.fn(async () => 'ended' as const)
    await runSpeechPlan(speechPlan(haus, 0.6)!, { playDeck, speakText: async () => {} })
    expect(playDeck).toHaveBeenCalledWith('deck-1', 'haus.mp3', 0.6, undefined)
  })

  it('plays stored example audio in order and skips a sentence that has no file', async () => {
    expect(
      exampleClips(
        [{ audioName: ' s1.mp3 ' }, {}, { audioName: 's2.mp3' }, { audioName: 's3.mp3' }, { audioName: 's4.mp3' }],
        'deck-1',
      ),
    ).toEqual(['s1.mp3', 's2.mp3', 's3.mp3'])
    expect(exampleClips([{ audioName: 's1.mp3' }], '')).toEqual([])

    const played: string[] = []
    await playExampleClips('deck-1', ['s1.mp3', 's2.mp3', 's3.mp3'], 1, async (_deckId, name) => {
      played.push(name)
      return name === 's2.mp3' ? 'missing' : 'ended'
    }, () => true)
    expect(played).toEqual(['s1.mp3', 's2.mp3', 's3.mp3'])

    const stopped: string[] = []
    await playExampleClips('deck-1', ['s1.mp3', 's2.mp3'], 1, async (_deckId, name) => {
      stopped.push(name)
      return 'stopped'
    }, () => true)
    expect(stopped).toEqual(['s1.mp3'])

    const clips: Array<string | null> = []
    await playExampleClips('deck-1', ['s1.mp3', 's2.mp3'], 1, async () => 'ended', () => true, (name) => {
      clips.push(name)
    })
    expect(clips).toEqual(['s1.mp3', 's2.mp3', null])
  })

  it('puts the deck file on the copy cue, and skips the cue when autoplay is off', () => {
    expect(copyAutoCue(true, ' Haus ', 1, haus)).toEqual({
      text: 'Haus',
      rate: 1,
      sourceDeckId: 'deck-1',
      audioName: 'haus.mp3',
    })
    expect(copyAutoCue(false, 'Haus', 1, haus)).toBeNull()
  })
})

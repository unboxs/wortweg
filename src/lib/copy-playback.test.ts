import { describe, expect, it } from 'vitest'
import { finishAccurateCopy } from './copy-playback'

const slow = {
  autoSpeak: true,
  slowRate: 0.6,
  sourceDeckId: 'deck-1',
  audioName: 'haus.mp3',
}

describe('accurate copy starts the slow reading, then may advance', () => {
  it('does not play or advance when the copy is incomplete or wrong', async () => {
    const played: string[] = []
    const play = async (cue: { text: string }) => {
      played.push(cue.text)
    }
    await expect(finishAccurateCopy({ ...slow, typed: 'Hau', text: 'Haus', play })).resolves.toBe(false)
    await expect(finishAccurateCopy({ ...slow, typed: 'Hause', text: 'Haus', play })).resolves.toBe(false)
    await expect(finishAccurateCopy({ ...slow, typed: '   ', text: 'Haus', play })).resolves.toBe(false)
    await expect(finishAccurateCopy({ ...slow, typed: '', text: 'der Test', play })).resolves.toBe(false)
    await expect(finishAccurateCopy({ ...slow, typed: 'haus', text: 'Haus', play })).resolves.toBe(false)
    await expect(finishAccurateCopy({ ...slow, typed: 'der test', text: 'der Test', play })).resolves.toBe(false)
    expect(played).toEqual([])
  })

  it('waits until the slow reading finishes before an accurate copy can advance', async () => {
    const calls: { text: string; rate: number; sourceDeckId?: string; audioName?: string }[] = []
    let release: () => void = () => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    let settled = false
    const pending = finishAccurateCopy({
      ...slow,
      typed: ' Haus ',
      text: 'Haus',
      play: async (cue) => {
        calls.push(cue)
        await gate
      },
    }).then((ready) => {
      settled = true
      return ready
    })
    await Promise.resolve()
    expect(settled).toBe(false)
    expect(calls).toEqual([{ text: 'Haus', rate: 0.6, sourceDeckId: 'deck-1', audioName: 'haus.mp3' }])
    release()
    await expect(pending).resolves.toBe(true)
    expect(settled).toBe(true)
    expect(calls).toHaveLength(1)
  })

  it('keeps umlaut and ß flexibility when the case matches, and does not advance on a case miss', async () => {
    let played = false
    const play = async () => {
      played = true
    }
    await expect(
      finishAccurateCopy({ ...slow, autoSpeak: false, typed: 'Kaese', text: 'Käse', play }),
    ).resolves.toBe(true)
    await expect(
      finishAccurateCopy({ ...slow, autoSpeak: true, typed: 'Strasse', text: 'Straße', play }),
    ).resolves.toBe(true)
    expect(played).toBe(true)
    played = false
    await expect(
      finishAccurateCopy({ ...slow, autoSpeak: true, typed: 'strasse', text: 'Straße', play }),
    ).resolves.toBe(false)
    await expect(
      finishAccurateCopy({ ...slow, autoSpeak: false, typed: 'der test', text: 'der Test', play }),
    ).resolves.toBe(false)
    expect(played).toBe(false)
  })
})

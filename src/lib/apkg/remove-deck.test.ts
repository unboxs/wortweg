import { describe, expect, it } from 'vitest'
import { createDeckCatalog } from './deck-catalog'
import { REMOVAL_FAILED_MESSAGE } from './messages'
import { commitDeckRemoval } from './remove-deck'
import type { DeckRecord } from './types'

function deck(id: string, name = id): DeckRecord {
  return {
    id,
    name,
    packId: id,
    guids: [],
    importedAt: 1,
    noteCount: 1,
    skipped: 0,
    mediaCount: 0,
    mediaBytes: 0,
    mediaIncomplete: false,
    mediaFromBackupOnly: false,
    levels: [],
    expectsMedia: false,
  }
}

describe('deck removal on screen', () => {
  it('does not let an older list read put a removed deck back', async () => {
    let resolveLoad: (decks: DeckRecord[]) => void = () => {}
    const catalog = createDeckCatalog(
      () =>
        new Promise((resolve) => {
          resolveLoad = resolve
        }),
    )
    catalog.replace([deck('a', '合成德语')])
    const pending = catalog.reload()
    catalog.forget('a')
    resolveLoad([deck('a', '合成德语')])
    await pending
    expect(catalog.getSnapshot().decks).toEqual([])
    expect(catalog.getSnapshot().removalEpoch).toBe(1)
  })

  it('shows a Chinese error and puts the deck back when deletion throws', async () => {
    const kept = deck('a', '合成德语')
    const catalog = createDeckCatalog(async () => {
      throw new Error('IndexedDB')
    })
    catalog.replace([kept])
    const result = await commitDeckRemoval(
      { id: kept.id, name: kept.name },
      {
        deleteDeck: async () => {
          throw new DOMException('The operation failed.', 'UnknownError')
        },
        forget: catalog.forget,
        restore: catalog.replace,
        current: () => catalog.getSnapshot().decks,
        reload: () => catalog.reload(),
      },
    )
    expect(result.ok).toBe(false)
    expect(result.message).toBe(REMOVAL_FAILED_MESSAGE)
    expect(result.message).toContain('还在')
    expect(result.message).not.toContain('已移除')
    expect(catalog.getSnapshot().decks.map((item) => item.id)).toEqual(['a'])
  })
})

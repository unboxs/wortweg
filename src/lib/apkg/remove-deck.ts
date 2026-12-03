import { REMOVAL_FAILED_MESSAGE, removalSuccessMessage } from './messages'
import type { DeckRecord } from './types'

export async function commitDeckRemoval(
  deck: { id: string; name: string },
  actions: {
    deleteDeck: (id: string) => Promise<void>
    forget: (id: string) => void
    restore: (decks: DeckRecord[]) => void
    current: () => DeckRecord[]
    reload: () => Promise<void>
  },
): Promise<{ ok: true; message: string } | { ok: false; message: string }> {
  const previous = actions.current()
  actions.forget(deck.id)
  try {
    await actions.deleteDeck(deck.id)
  } catch {
    actions.restore(previous)
    return { ok: false, message: REMOVAL_FAILED_MESSAGE }
  }
  try {
    await actions.reload()
  } catch {
    // 牌组已经从库里删除。画面在 forget 时就拿掉了它，读列表失败也不能再说它还在。
  }
  return { ok: true, message: removalSuccessMessage(deck.name) }
}

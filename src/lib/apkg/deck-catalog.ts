import type { DeckRecord } from './types'

export interface DeckSnapshot {
  decks: DeckRecord[]
  ready: boolean
  /** 每次从界面拿掉一套牌就加一。导入成功条靠它收起来，避免移除后仍写着「已导入」。 */
  removalEpoch: number
}

/**
 * 已导入牌组的当前画面。
 * IndexedDB 的读取可能比删除更慢才返回；旧的那次读取不能把刚移除的牌组又画回去。
 */
export function createDeckCatalog(load: () => Promise<DeckRecord[]>) {
  let generation = 0
  let snapshot: DeckSnapshot = { decks: [], ready: false, removalEpoch: 0 }
  const listeners = new Set<() => void>()

  const emit = () => {
    for (const listener of listeners) listener()
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    getSnapshot(): DeckSnapshot {
      return snapshot
    },
    async reload(): Promise<void> {
      const gen = ++generation
      try {
        const decks = await load()
        if (gen !== generation) return
        snapshot = { ...snapshot, decks, ready: true }
      } catch {
        if (gen !== generation) return
        snapshot = { ...snapshot, ready: true }
      }
      emit()
    },
    forget(deckId: string) {
      generation += 1
      snapshot = {
        decks: snapshot.decks.filter((deck) => deck.id !== deckId),
        ready: true,
        removalEpoch: snapshot.removalEpoch + 1,
      }
      emit()
    },
    forgetAll() {
      generation += 1
      snapshot = { decks: [], ready: true, removalEpoch: snapshot.removalEpoch + 1 }
      emit()
    },
    replace(decks: DeckRecord[]) {
      generation += 1
      snapshot = { ...snapshot, decks, ready: true }
      emit()
    },
  }
}

import { useEffect, useSyncExternalStore } from 'react'
import { createDeckCatalog } from '../lib/apkg/deck-catalog'
import { listDecks } from '../lib/apkg/storage'

const catalog = createDeckCatalog(() => listDecks())

export function notifyApkgChanged() {
  void catalog.reload()
}

export function forgetImportedDeck(deckId: string) {
  catalog.forget(deckId)
}

export function forgetAllImported() {
  catalog.forgetAll()
}

export function restoreImportedDecks(decks: Parameters<typeof catalog.replace>[0]) {
  catalog.replace(decks)
}

export function getImportedDecks() {
  return catalog.getSnapshot().decks
}

export function reloadImportedDecks() {
  return catalog.reload()
}

export function useImportedDecks() {
  const snapshot = useSyncExternalStore(catalog.subscribe, catalog.getSnapshot, catalog.getSnapshot)
  useEffect(() => {
    if (!snapshot.ready) void catalog.reload()
  }, [snapshot.ready])
  return {
    decks: snapshot.decks,
    ready: snapshot.ready,
    removalEpoch: snapshot.removalEpoch,
    reload: reloadImportedDecks,
  }
}

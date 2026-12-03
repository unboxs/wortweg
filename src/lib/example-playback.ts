// 例句播放状态：记录当前播放的导入例句音频，供 UI 高亮该句
// 模块级存储，本文件不引入 React

export type PlayingExample = { deckId: string; audioName: string } | null

let current: PlayingExample = null
const listeners = new Set<() => void>()

function notify(): void {
  for (const fn of listeners) fn()
}

// 归一：去空白；deckId 或 audioName 为空视为 null
function normalize(next: PlayingExample): PlayingExample {
  if (!next) return null
  const deckId = next.deckId.trim()
  const audioName = next.audioName.trim()
  if (!deckId || !audioName) return null
  return { deckId, audioName }
}

function same(a: PlayingExample, b: PlayingExample): boolean {
  if (!a || !b) return a === b
  return a.deckId === b.deckId && a.audioName === b.audioName
}

export function playingExample(): PlayingExample {
  return current
}

// 仅在实际变化时写入并通知
export function setPlayingExample(next: PlayingExample): void {
  const norm = normalize(next)
  if (same(norm, current)) return
  current = norm
  notify()
}

export function clearPlayingExample(): void {
  if (!current) return
  current = null
  notify()
}

export function isPlayingExample(deckId: string | undefined, audioName: string | undefined): boolean {
  if (!current || !deckId || !audioName) return false
  return current.deckId === deckId.trim() && current.audioName === audioName.trim()
}

export function subscribePlayingExample(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

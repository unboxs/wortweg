import { useEffect, useMemo, useState } from 'react'
import { useStore } from '../store'
import { BANK } from '../data/bank'
import { useImportedDecks } from './useImportedDecks'
import { listNotes } from '../lib/apkg/storage'
import { noteToSeed } from '../lib/apkg/seed'
import { stageOf } from '../lib/goldlist'
import { loadWordSkillStats } from '../lib/bank-answer-events'
import { graduatedHeads } from '../lib/word-mastery-score'
import { wordHeadKey } from '../lib/word-mastery'
import { loadBankPathReview } from '../lib/bank-path-review'

export type PracticeSource =
  | { kind: 'mastered' }
  | { kind: 'bank'; id: string }
  | { kind: 'import'; id: string }
  | { kind: 'list'; id: string }

export interface PracticeEntry {
  german: string
  zh: string
  example?: string
  examples?: { de: string; zh?: string; audioName?: string }[]
  sourceDeckId?: string
  audioName?: string
}

function firstExample(examples?: { de: string; zh?: string; audioName?: string }[]): string | undefined {
  return examples && examples.length > 0 ? examples[0].de : undefined
}

export function usePracticePool(source: PracticeSource | null): {
  entries: PracticeEntry[]
  loading: boolean
  label: string
  emptyHint: string
} {
  const lists = useStore((s) => s.lists)
  const { decks, ready } = useImportedDecks()
  const [importEntries, setImportEntries] = useState<PracticeEntry[]>([])
  const [importLoading, setImportLoading] = useState(false)

  const isImport = source?.kind === 'import'
  const importDeck = isImport ? decks.find((d) => d.id === (source as { id: string }).id) : undefined

  useEffect(() => {
    if (!isImport || !importDeck) {
      setImportEntries([])
      setImportLoading(false)
      return
    }
    let cancelled = false
    setImportLoading(true)
    listNotes(importDeck.id)
      .then((notes) => {
        if (cancelled) return
        const mapped: PracticeEntry[] = notes.map((n) => {
          const seed = noteToSeed(n, importDeck.name)
          return {
            german: seed.german,
            zh: seed.zh,
            example: seed.example ?? firstExample(seed.examples),
            examples: seed.examples,
            sourceDeckId: seed.sourceDeckId,
            audioName: seed.audioName,
          }
        })
        setImportEntries(mapped)
        setImportLoading(false)
      })
      .catch(() => {
        if (cancelled) return
        setImportEntries([])
        setImportLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [isImport, importDeck?.id, importDeck?.name])

  return useMemo(() => {
    if (!source) {
      return { entries: [], loading: false, label: '', emptyHint: '请先选择一个词源' }
    }
    // 掌握达标的词（正确率 + 记忆保持率）退出自由练习池；「已掌握」源是用户主动温习，不滤。
    const graduated =
      source.kind === 'mastered' ? new Set<string>() : graduatedHeads(loadWordSkillStats(), loadBankPathReview())
    const notGraduated = (entries: PracticeEntry[]) =>
      graduated.size === 0 ? entries : entries.filter((e) => !graduated.has(wordHeadKey(e.german)))

    if (source.kind === 'mastered') {
      const entries: PracticeEntry[] = []
      for (const list of lists) {
        for (const e of list.entries) {
          if (e.mastered) {
            entries.push({
              german: e.german,
              zh: e.zh,
              example: e.example,
              examples: e.examples,
              sourceDeckId: e.sourceDeckId,
              audioName: e.audioName,
            })
          }
        }
      }
      return {
        entries,
        loading: false,
        label: '已掌握',
        emptyHint: '还没有已掌握的词',
      }
    }

    if (source.kind === 'bank') {
      const theme = BANK.find((b) => b.id === source.id)
      if (!theme) {
        return { entries: [], loading: false, label: '', emptyHint: '这个主题暂时没有词' }
      }
      const entries: PracticeEntry[] = notGraduated(
        theme.entries.map((e) => ({
          german: e.german,
          zh: e.zh,
          example: e.example,
        })),
      )
      return {
        entries,
        loading: false,
        label: theme.name,
        emptyHint: '这个主题暂时没有词',
      }
    }

    if (source.kind === 'import') {
      return {
        entries: notGraduated(importEntries),
        loading: !ready || importLoading,
        label: importDeck?.name ?? '已导入',
        emptyHint: ready ? '这份牌组是空的' : '正在载入…',
      }
    }

    const list = lists.find((l) => l.id === source.id)
    if (!list) {
      return { entries: [], loading: false, label: '', emptyHint: '这份列表不存在了' }
    }
    const entries: PracticeEntry[] = notGraduated(
      list.entries.map((e) => ({
        german: e.german,
        zh: e.zh,
        example: e.example,
        examples: e.examples,
        sourceDeckId: e.sourceDeckId,
        audioName: e.audioName,
      })),
    )
    return {
      entries,
      loading: false,
      label: list.name,
      emptyHint: '这份列表是空的',
    }
  }, [source, lists, importEntries, importLoading, ready, importDeck?.name])
}

// helper used by picker to know which lists are currently writable (writing stage)
export function useWritingLists(): { id: string; name: string; count: number }[] {
  const lists = useStore((s) => s.lists)
  const cooldownDays = useStore((s) => s.settings.cooldownDays)
  return lists
    .filter((l) => stageOf(l, cooldownDays) === 'writing')
    .map((l) => ({ id: l.id, name: l.name, count: l.entries.length }))
}

export function useMasteredCount(): number {
  const lists = useStore((s) => s.lists)
  let n = 0
  for (const l of lists) for (const e of l.entries) if (e.mastered) n++
  return n
}


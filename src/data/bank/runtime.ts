import type { BankCategory, BankEntry } from '../../types'

export type WordBankEntry = BankEntry & {
  source?: string
  lessonIds?: string[]
  level?: string
  confidence?: number
}

export type WordBankCategory = {
  id: string
  name: string
  nameDe: string
  entries: WordBankEntry[]
}

export type WordBankFile = {
  version: number | string
  categories: WordBankCategory[]
}

export let BANK: BankCategory[] = []
export let BANK_TOTAL = 0
export let bankStatus: 'idle' | 'loading' | 'ready' | 'error' = 'idle'
export let bankError: string | null = null

let inFlight: Promise<BankCategory[]> | null = null

function toBankCategories(file: WordBankFile): BankCategory[] {
  return file.categories.map((cat) => ({
    id: cat.id,
    name: cat.name,
    nameDe: cat.nameDe,
    entries: cat.entries.map((e) => ({
      german: e.german,
      zh: e.zh,
      plural: e.plural,
      example: e.example,
      source: e.source,
      lessonIds: e.lessonIds,
      level: e.level,
      confidence: e.confidence,
    })),
  }))
}

export function setWordBank(categories: BankCategory[]): void {
  BANK = categories
  BANK_TOTAL = categories.reduce((sum, c) => sum + c.entries.length, 0)
  bankStatus = 'ready'
  bankError = null
  inFlight = null
}

export async function ensureWordBank(force = false): Promise<BankCategory[]> {
  if (!force && bankStatus === 'ready') return BANK
  if (!force && inFlight) return inFlight

  if (force) resetWordBankForTests()

  bankStatus = 'loading'
  bankError = null

  inFlight = (async () => {
    try {
      const res = await fetch('/data/word-bank.json', { cache: 'no-cache' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const file = (await res.json()) as WordBankFile
      if (!file || !Array.isArray(file.categories)) throw new Error('invalid word bank schema')
      setWordBank(toBankCategories(file))
      return BANK
    } catch {
      bankStatus = 'error'
      bankError = '词库加载失败，请检查 /data/word-bank.json'
      inFlight = null
      throw new Error(bankError)
    }
  })()

  return inFlight
}

export function getBank(): BankCategory[] {
  return bankStatus === 'ready' ? BANK : []
}

export function resetWordBankForTests(): void {
  BANK = []
  BANK_TOTAL = 0
  bankStatus = 'idle'
  bankError = null
  inFlight = null
}

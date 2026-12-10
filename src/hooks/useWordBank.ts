import { useCallback, useEffect, useState } from 'react'
import type { BankCategory } from '../types'
import {
  BANK,
  BANK_TOTAL,
  bankError,
  bankStatus,
  ensureWordBank,
  resetWordBankForTests,
} from '../data/bank/runtime'

export type WordBankState = {
  categories: BankCategory[]
  total: number
  status: 'idle' | 'loading' | 'ready' | 'error'
  error: string | null
  reload: () => Promise<void>
}

export function useWordBank(): WordBankState {
  const [categories, setCategories] = useState<BankCategory[]>(BANK)
  const [total, setTotal] = useState(BANK_TOTAL)
  const [status, setStatus] = useState(bankStatus)
  const [error, setError] = useState<string | null>(bankError)

  const load = useCallback(async (force = false) => {
    setStatus('loading')
    setError(null)
    try {
      const cats = await ensureWordBank(force)
      setCategories(cats)
      setTotal(cats.reduce((sum, c) => sum + c.entries.length, 0))
      setStatus('ready')
      setError(null)
    } catch {
      setCategories([])
      setTotal(0)
      setStatus('error')
      setError('词库加载失败，请检查 /data/word-bank.json')
    }
  }, [])

  useEffect(() => {
    void load(false)
  }, [load])

  const reload = useCallback(async () => {
    resetWordBankForTests()
    await load(true)
  }, [load])

  return { categories, total, status, error, reload }
}

/**
 * 运行时词库：浏览器从 /data/word-bank.json 加载。
 * TS 模块（./a1.ts 等）仅作为 scripts/build-word-bank.mjs 的生成源。
 */
export {
  BANK,
  BANK_TOTAL,
  bankStatus,
  bankError,
  ensureWordBank,
  getBank,
  resetWordBankForTests,
  setWordBank,
} from './runtime'
export type { WordBankFile, WordBankCategory, WordBankEntry } from './runtime'

/**
 * 统一词形身份：背单词、Goldlist、课程、Anki 外来卡牌用同一个归一化键认词，
 * 避免同一词在各系统里重复从零学。Anki 内容不可控，只通过这个键并入
 * 「已会」判断（去重与展示），不进入课程大纲与阶梯调度规则。
 */
import { normalizeBankHead } from './bank-path-order'
import { normalizeDe } from './goldlist'
import { parseBankLearnedKey, type BankLearnedKey } from './bank-learned'

/** 词形键：去冠词、小写、变音字母折叠（der Käse / Käse / Kaese 归一）。 */
export function wordHeadKey(german: string): string {
  return normalizeDe(normalizeBankHead(german))
}

export interface MasterySources {
  /** 背单词已学键（categoryId::german） */
  bankLearned?: Iterable<BankLearnedKey>
  /** Goldlist 词条德语（任意列表，含已掌握与在册词条由调用方决定口径） */
  goldlistGerman?: Iterable<string>
  /** 课程已完成单元的词条德语（调用方从课程数据提取） */
  courseGerman?: Iterable<string>
}

/** 已会词形集合：任一来源学过即算会，供去重与难度展示。 */
export function masteredHeads(sources: MasterySources): Set<string> {
  const out = new Set<string>()
  const add = (german: string | undefined) => {
    if (!german) return
    const k = wordHeadKey(german)
    if (k) out.add(k)
  }
  for (const key of sources.bankLearned ?? []) {
    add(parseBankLearnedKey(key)?.german ?? key.split('::').slice(1).join('::'))
  }
  for (const g of sources.goldlistGerman ?? []) add(g)
  for (const g of sources.courseGerman ?? []) add(g)
  return out
}

export function isHeadKnown(heads: ReadonlySet<string>, german: string): boolean {
  return heads.has(wordHeadKey(german))
}

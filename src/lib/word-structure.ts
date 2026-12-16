/**
 * 词素拆分（构词法标注）：冠词性别、复合词词根+连接音、指小词尾、动词词尾、
 * 形容词最高级。复合词拆分复用 bank-path-order 的保守检测（词典词根 + 假阳性名单），
 * 动词词干来自词库动词条目词干集，避免对普通名词乱切词尾。
 */
import { findCompoundParts, normalizeBankHead } from './bank-path-order'

export type SegmentKind =
  | 'article-m'
  | 'article-f'
  | 'article-n'
  | 'stem'
  | 'connector'
  | 'diminutive'
  | 'verb-ending'
  | 'adj-ending'

export interface WordSegment {
  text: string
  kind: SegmentKind
  label: string
  gloss?: string
}

export interface WordMaps {
  lemmaSet: Set<string>
  glosses: Map<string, string>
  stems: Set<string>
}

interface BankEntryLike {
  categoryId?: string
  german: string
  zh: string
}

/** 从词库条目构建拆分词典：lemma 集、每词中文释义、动词词干集。 */
export function buildWordMaps(entries: readonly BankEntryLike[]): WordMaps {
  const lemmaSet = new Set<string>()
  const glosses = new Map<string, string>()
  const stems = new Set<string>()
  for (const e of entries) {
    const head = normalizeBankHead(e.german)
    if (!head) continue
    lemmaSet.add(head)
    if (!glosses.has(head) && e.zh) glosses.set(head, e.zh)
    const isVerbish = e.categoryId === 'verben' || /(?:ern|eln)$/.test(head)
    if (isVerbish) {
      const stem = head.replace(/(?:ern|eln|en|n)$/, '')
      if (stem.length >= 3) stems.add(stem)
    }
  }
  return { lemmaSet, glosses, stems }
}

const ARTICLE_GENDER: Record<string, { kind: SegmentKind; label: string }> = {
  der: { kind: 'article-m', label: '冠词·阳性' },
  ein: { kind: 'article-m', label: '冠词·阳性' },
  einen: { kind: 'article-m', label: '冠词·阳性' },
  einem: { kind: 'article-m', label: '冠词·阳性' },
  eines: { kind: 'article-m', label: '冠词·阳性' },
  die: { kind: 'article-f', label: '冠词·阴性' },
  eine: { kind: 'article-f', label: '冠词·阴性' },
  einer: { kind: 'article-f', label: '冠词·阴性' },
  das: { kind: 'article-n', label: '冠词·中性' },
}

const VERB_ENDINGS: Array<{ ending: string; label: string }> = [
  { ending: 'est', label: '第二人称 -est' },
  { ending: 'ern', label: '不定式 -ern' },
  { ending: 'eln', label: '不定式 -eln' },
  { ending: 'en', label: '不定式 -en' },
  { ending: 'st', label: '你 · 第二人称' },
  { ending: 'e', label: '我 · 第一人称' },
  { ending: 't', label: '他/她 · 第三人称' },
  { ending: 'n', label: '不定式 -n' },
]

export interface AnalyzeOptions {
  lemmaSet?: ReadonlySet<string>
  glosses?: ReadonlyMap<string, string>
  stems?: ReadonlySet<string>
}

export function analyzeWord(german: string, opts: AnalyzeOptions = {}): WordSegment[] {
  const raw = german.trim()
  if (!raw) return []
  const segments: WordSegment[] = []

  let rest = raw
  const artMatch = raw.match(/^([A-Za-zÄÖÜäöüß]+)\s+(.+)$/)
  if (artMatch && ARTICLE_GENDER[artMatch[1].toLowerCase()]) {
    const info = ARTICLE_GENDER[artMatch[1].toLowerCase()]
    segments.push({ text: artMatch[1], kind: info.kind, label: info.label })
    rest = artMatch[2].trim()
  }

  const glossOf = (headLower: string) => opts.glosses?.get(headLower)
  const pushStem = (text: string) => {
    segments.push({ text, kind: 'stem', label: '词根', gloss: glossOf(text.toLowerCase()) })
  }

  // 短语（空格）只标冠词，整体作词根
  if (/\s/.test(rest)) {
    pushStem(rest)
    return segments
  }

  // 指小词尾 -chen/-lein（优先于复合拆分）
  const dim = rest.match(/^(.+?)(chen|lein)$/i)
  if (dim && dim[1].length >= 3) {
    pushStem(dim[1])
    segments.push({ text: dim[2], kind: 'diminutive', label: '指小词尾·小' })
    return segments
  }

  // 复合词：按词典词根切分，缺失的中间字母是连接音（Fugenlaut）
  if (opts.lemmaSet) {
    const head = rest.toLowerCase()
    const parts = findCompoundParts(head, opts.lemmaSet as Set<string>)
    if (parts && parts.length >= 2) {
      const baseLen = segments.length
      let pos = 0
      let complete = true
      for (const part of parts) {
        const at = head.indexOf(part, pos)
        if (at < 0) {
          complete = false
          break
        }
        if (at > pos) {
          segments.push({ text: rest.slice(pos, at), kind: 'connector', label: '连接音' })
        }
        pushStem(rest.slice(at, at + part.length))
        pos = at + part.length
      }
      if (complete && pos === rest.length) return segments
      segments.length = baseLen
    }
  }

  const lower = rest.toLowerCase()

  // 形容词最高级 -sten/-esten
  const superlative = rest.match(/^(.+?)(sten|esten)$/i)
  if (superlative && superlative[1].length >= 3) {
    pushStem(superlative[1])
    segments.push({ text: superlative[2], kind: 'adj-ending', label: '最高级词尾' })
    return segments
  }

  // 动词词尾：词干必须在动词词干集里；短词尾（e/t/st）要求整词不是已学词条本身
  if (opts.stems) {
    for (const { ending, label } of VERB_ENDINGS) {
      if (!lower.endsWith(ending) || lower.length - ending.length < 3) continue
      const stem = lower.slice(0, lower.length - ending.length)
      if (!opts.stems.has(stem)) continue
      const isInfinitive = ['en', 'ern', 'eln', 'n'].includes(ending)
      if (!isInfinitive && opts.lemmaSet?.has(lower)) continue
      pushStem(rest.slice(0, rest.length - ending.length))
      segments.push({ text: rest.slice(rest.length - ending.length), kind: 'verb-ending', label })
      return segments
    }
  }

  pushStem(rest)
  return segments
}

/**
 * 词素拆分（构词法标注）：冠词性别、复合词词根+连接音、派生前缀、
 * 指小词尾、名词/形容词派生词尾、动词词尾、复数词尾、比较级/最高级。
 *
 * 德语构词三大机制：
 * - Komposition（合成）：末词根（Grundwort）决定词性与冠词；
 * - Derivation（派生）：前缀（不可分 ver-/be-/er-/ent-…，可分 auf-/an-…）
 *   与词尾（-ung/-heit/-chen/-lich/…），词尾常决定冠词；
 * - Konversion（转化）：词性转换，无标记。
 * 复合词拆分复用 bank-path-order 的保守检测（词典词根 + 假阳性名单）。
 */
import { findCompoundParts, normalizeBankHead } from './bank-path-order'

export type SegmentKind =
  | 'article-m'
  | 'article-f'
  | 'article-n'
  | 'stem'
  | 'connector'
  | 'prefix'
  | 'diminutive'
  | 'noun-suffix'
  | 'adj-suffix'
  | 'verb-ending'
  | 'adj-ending'
  | 'plural'

export type Gender = 'm' | 'f' | 'n'

export interface WordSegment {
  text: string
  kind: SegmentKind
  label: string
  gloss?: string
  /** 该段推导出的冠词性别（名词词尾、末词根、冠词本身） */
  gender?: Gender
}

export interface WordMaps {
  lemmaSet: Set<string>
  glosses: Map<string, string>
  stems: Set<string>
  /** lemma（去冠词小写）→ 冠词性别，来自词库条目自带的 der/die/das */
  genders: Map<string, Gender>
}

interface BankEntryLike {
  categoryId?: string
  german: string
  zh: string
}

const ARTICLE_OF: Record<Gender, string> = { m: 'der', f: 'die', n: 'das' }

export const articleOf = (g: Gender): string => ARTICLE_OF[g]

/** 冠词表：含定冠词与物主/不定冠词常见形式。 */
export const ARTICLE_GENDER: Record<string, { gender: Gender; label: string }> = (() => {
  const out: Record<string, { gender: Gender; label: string }> = {}
  const groups: Array<[Gender, string[]]> = [
    ['m', ['der', 'ein', 'einen', 'einem', 'eines', 'den', 'dem', 'des', 'kein', 'keinen', 'keinem', 'keines', 'mein', 'dein', 'sein', 'ihr', 'unser', 'euer']],
    ['f', ['die', 'eine', 'einer', 'keine', 'keiner', 'meine', 'deine', 'seine', 'ihre', 'unsere', 'eure']],
    ['n', ['das', 'ein', 'einem', 'eines', 'kein', 'keinem', 'keines', 'mein', 'dein', 'sein', 'ihr', 'unser', 'euer']],
  ]
  // ein/kein/mein… 形式在阳性与中性同形：先写中性再写阳性会覆盖；保留首次写入（m 优先）并单独修正
  for (const [gender, forms] of groups) {
    for (const f of forms) {
      if (!out[f]) out[f] = { gender, label: `冠词·${{ m: '阳性', f: '阴性', n: '中性' }[gender]}` }
    }
  }
  // 同形冠词：ein/kein/mein… 无词尾时按中性提示（das Kind 最常见），但标注为「阳/中同形」
  for (const f of ['ein', 'kein', 'mein', 'dein', 'sein', 'ihr', 'unser', 'euer']) {
    out[f] = { gender: 'n', label: '冠词·阳/中同形' }
  }
  return out
})()

/** 名词派生词尾 → 冠词性别与中文说明。 */
const NOUN_SUFFIXES: Array<{ suffix: string; gender: Gender; label: string }> = [
  { suffix: 'ungen', gender: 'f', label: '复数 · 名词尾' },
  { suffix: 'ung', gender: 'f', label: '名词尾 · 动作/结果' },
  { suffix: 'heiten', gender: 'f', label: '复数 · 名词尾' },
  { suffix: 'heit', gender: 'f', label: '名词尾 · 性质' },
  { suffix: 'keiten', gender: 'f', label: '复数 · 名词尾' },
  { suffix: 'keit', gender: 'f', label: '名词尾 · 性质' },
  { suffix: 'schaft', gender: 'f', label: '名词尾 · 集合/关系' },
  { suffix: 'ion', gender: 'f', label: '名词尾 · 外来词' },
  { suffix: 'tät', gender: 'f', label: '名词尾 · 外来词' },
  { suffix: 'ität', gender: 'f', label: '名词尾 · 外来词' },
  { suffix: 'ik', gender: 'f', label: '名词尾 · 学科' },
  { suffix: 'ie', gender: 'f', label: '名词尾 · 外来词' },
  { suffix: 'age', gender: 'f', label: '名词尾 · 外来词' },
  { suffix: 'enz', gender: 'f', label: '名词尾 · 外来词' },
  { suffix: 'anz', gender: 'f', label: '名词尾 · 外来词' },
  { suffix: 'ur', gender: 'f', label: '名词尾 · 外来词' },
  { suffix: 'ment', gender: 'n', label: '名词尾 · 外来词' },
  { suffix: 'nis', gender: 'n', label: '名词尾 · 结果/状态' },
  { suffix: 'tum', gender: 'n', label: '名词尾 · 领域' },
  { suffix: 'sal', gender: 'n', label: '名词尾 · 古词' },
  { suffix: 'ma', gender: 'n', label: '名词尾 · 希腊语' },
  { suffix: 'um', gender: 'n', label: '名词尾 · 拉丁语' },
  { suffix: 'ett', gender: 'n', label: '名词尾 · 外来词' },
  { suffix: 'ling', gender: 'm', label: '名词尾 · 人/物' },
  { suffix: 'ismus', gender: 'm', label: '名词尾 · 主义' },
  { suffix: 'or', gender: 'm', label: '名词尾 · 施动者' },
  { suffix: 'ant', gender: 'm', label: '名词尾 · 人' },
  { suffix: 'ent', gender: 'm', label: '名词尾 · 人' },
  { suffix: 'ist', gender: 'm', label: '名词尾 · 人' },
  { suffix: 'loge', gender: 'm', label: '名词尾 · 职业' },
  { suffix: 'in', gender: 'f', label: '阴性词尾 · 女性' },
  { suffix: 'er', gender: 'm', label: '施动词尾 · 做…的人/物' },
]

/** 形容词派生词尾（无冠词，但说明词义结构）。 */
const ADJ_SUFFIXES: Array<{ suffix: string; label: string }> = [
  { suffix: 'mäßig', label: '形容词尾 · 依照' },
  { suffix: 'artig', label: '形容词尾 · 像…' },
  { suffix: 'fähig', label: '形容词尾 · 能…' },
  { suffix: 'lich', label: '形容词尾 · …的' },
  { suffix: 'isch', label: '形容词尾 · …性' },
  { suffix: 'bar', label: '形容词尾 · 可…' },
  { suffix: 'sam', label: '形容词尾 · 多…' },
  { suffix: 'haft', label: '形容词尾 · 具…' },
  { suffix: 'los', label: '形容词尾 · 无…' },
  { suffix: 'voll', label: '形容词尾 · 满…' },
  { suffix: 'reich', label: '形容词尾 · 多…' },
  { suffix: 'arm', label: '形容词尾 · 少…' },
  { suffix: 'frei', label: '形容词尾 · 免…' },
  { suffix: 'ig', label: '形容词尾 · …的' },
]

/** 动词可分前缀（重读，可分句）：长前缀优先匹配。 */
export const SEPARABLE_PREFIXES: readonly string[] = [
  'zurück', 'zusammen', 'gegenüber', 'entgegen', 'auseinander', 'herum', 'herein',
  'heraus', 'hinein', 'hinaus', 'voraus', 'vorbei', 'weiter', 'wieder', 'fest', 'frei',
  'kennen', 'statt', 'los', 'her', 'hin', 'weg', 'ab', 'an', 'auf', 'aus', 'bei', 'ein',
  'mit', 'nach', 'vor', 'zu', 'um', 'durch', 'über', 'unter', 'wider',
]

/** 动词不可分前缀（不重读，不可分句）。 */
export const INSEPARABLE_PREFIXES: readonly string[] = [
  'miss', 'emp', 'ent', 'ver', 'zer', 'be', 'ge', 'er',
]

export const DIMINUTIVE_SUFFIXES = ['chen', 'lein'] as const

function isVerbInfinitive(head: string): boolean {
  return /(?:en|n)$/.test(head)
}

/** 从词库条目构建拆分词典：lemma 集、每词中文释义、动词词干集、冠词性别。 */
export function buildWordMaps(entries: readonly BankEntryLike[]): WordMaps {
  const lemmaSet = new Set<string>()
  const glosses = new Map<string, string>()
  const stems = new Set<string>()
  const genders = new Map<string, Gender>()
  for (const e of entries) {
    const head = normalizeBankHead(e.german)
    if (!head) continue
    lemmaSet.add(head)
    if (!glosses.has(head) && e.zh) glosses.set(head, e.zh)
    const art = e.german.trim().match(/^(der|die|das)\s+/i)?.[1]?.toLowerCase()
    if (art && !genders.has(head)) genders.set(head, art === 'der' ? 'm' : art === 'die' ? 'f' : 'n')
    const isVerbish = e.categoryId === 'verben' || /(?:ern|eln)$/.test(head)
    if (isVerbish) {
      const stem = head.replace(/(?:ern|eln|en|n)$/, '')
      if (stem.length >= 3) stems.add(stem)
    }
  }
  return { lemmaSet, glosses, stems, genders }
}

export interface AnalyzeOptions {
  lemmaSet?: ReadonlySet<string>
  glosses?: ReadonlyMap<string, string>
  stems?: ReadonlySet<string>
  genders?: ReadonlyMap<string, Gender>
}

const VERB_ENDINGS: Array<{ ending: string; label: string }> = [
  { ending: 'est', label: '第二人称 -est' },
  { ending: 'test', label: '过去式第二人称' },
  { ending: 'ten', label: '过去式复数' },
  { ending: 'tet', label: '过去式你们' },
  { ending: 'te', label: '过去式 -te' },
  { ending: 'ern', label: '不定式 -ern' },
  { ending: 'eln', label: '不定式 -eln' },
  { ending: 'en', label: '不定式/复数 -en' },
  { ending: 'st', label: '你 · 第二人称' },
  { ending: 'e', label: '我 · 第一人称' },
  { ending: 't', label: '他/她 · 第三人称' },
  { ending: 'n', label: '不定式 -n' },
]

const CONJUGATION_ENDINGS = new Set(['est', 'st', 'e', 't', 'te', 'ten', 'test', 'tet'])

export function analyzeWord(german: string, opts: AnalyzeOptions = {}): WordSegment[] {
  const raw = german.trim()
  if (!raw) return []
  const segments: WordSegment[] = []

  let rest = raw
  const artMatch = raw.match(/^([A-Za-zÄÖÜäöüß]+)\s+(.+)$/)
  if (artMatch && ARTICLE_GENDER[artMatch[1].toLowerCase()]) {
    const info = ARTICLE_GENDER[artMatch[1].toLowerCase()]
    segments.push({ text: artMatch[1], kind: `article-${info.gender}` as SegmentKind, label: info.label, gender: info.gender })
    rest = artMatch[2].trim()
  }

  const glossOf = (headLower: string) => opts.glosses?.get(headLower)
  const pushStem = (text: string, extra?: Partial<WordSegment>) => {
    segments.push({ text, kind: 'stem', label: '词根', gloss: glossOf(text.toLowerCase()), ...extra })
  }

  // 短语：只标冠词，整体作词根
  if (/\s/.test(rest)) {
    pushStem(rest)
    return segments
  }

  const head = rest.toLowerCase()

  // 指小词尾 -chen/-lein：一律中性（das Mädchen / das Büchlein）
  for (const dim of DIMINUTIVE_SUFFIXES) {
    if (head.length - dim.length >= 3 && head.endsWith(dim)) {
      pushStem(rest.slice(0, rest.length - dim.length))
      segments.push({ text: rest.slice(rest.length - dim.length), kind: 'diminutive', label: '指小词尾 · 小', gender: 'n' })
      return segments
    }
  }

  // 复合词：按词典词根切分，缺失的中间字母是连接音（Fugenlaut）；末词根决定冠词
  if (opts.lemmaSet) {
    const parts = findCompoundParts(head, opts.lemmaSet as Set<string>)
    if (parts && parts.length >= 2) {
      const baseLen = segments.length
      let pos = 0
      let complete = true
      for (let pi = 0; pi < parts.length; pi++) {
        const part = parts[pi]
        const at = head.indexOf(part, pos)
        if (at < 0) {
          complete = false
          break
        }
        if (at > pos) {
          segments.push({ text: rest.slice(pos, at), kind: 'connector', label: '连接音' })
        }
        const last = pi === parts.length - 1
        const g = last ? opts.genders?.get(part) : undefined
        pushStem(rest.slice(at, at + part.length), last ? { label: g ? '末词根 · 定冠词' : '词根', gender: g } : undefined)
        pos = at + part.length
      }
      if (complete && pos === rest.length) return segments
      segments.length = baseLen
    }
  }

  // 动词：可分/不可分前缀 + 词干 + 词尾（词干须在动词词干集里）
  if (opts.stems) {
    const tryVerb = (prefixLen: number, prefixLabel?: string): boolean => {
      const afterPrefix = head.slice(prefixLen)
      for (const { ending, label } of VERB_ENDINGS) {
        if (!afterPrefix.endsWith(ending)) continue
        const stem = afterPrefix.slice(0, afterPrefix.length - ending.length)
        if (stem.length < 3 || !opts.stems!.has(stem)) continue
        if (CONJUGATION_ENDINGS.has(ending) && opts.lemmaSet?.has(head)) continue
        let cut = prefixLen
        if (prefixLen > 0) {
          segments.push({ text: rest.slice(0, prefixLen), kind: 'prefix', label: prefixLabel ?? '前缀' })
        }
        pushStem(rest.slice(cut, rest.length - ending.length))
        segments.push({ text: rest.slice(rest.length - ending.length), kind: 'verb-ending', label })
        return true
      }
      return false
    }
    for (const p of INSEPARABLE_PREFIXES) {
      if (head.startsWith(p) && tryVerb(p.length, '不可分前缀')) return segments
    }
    for (const p of SEPARABLE_PREFIXES) {
      if (head.startsWith(p) && head.length - p.length >= 4 && tryVerb(p.length, '可分前缀')) return segments
    }
    if (isVerbInfinitive(head) && tryVerb(0)) return segments
    if (tryVerb(0)) return segments
  }

  // 形容词最高级 -sten/-esten
  const superlative = rest.match(/^(.+?)(sten|esten)$/i)
  if (superlative && superlative[1].length >= 3) {
    pushStem(superlative[1])
    segments.push({ text: superlative[2], kind: 'adj-ending', label: '最高级词尾' })
    return segments
  }

  // 形容词派生词尾：词干须是词库词（避免 billig → bill + ig）
  for (const { suffix, label } of ADJ_SUFFIXES) {
    if (head.length - suffix.length < 3 || !head.endsWith(suffix)) continue
    const stem = head.slice(0, head.length - suffix.length)
    if (!opts.lemmaSet?.has(stem) && !opts.stems?.has(stem)) continue
    pushStem(rest.slice(0, rest.length - suffix.length))
    segments.push({ text: rest.slice(rest.length - suffix.length), kind: 'adj-suffix', label })
    return segments
  }

  // 名词派生词尾：词尾决定冠词（-ung → die, -chen → das, -ling → der…）
  for (const { suffix, gender, label } of NOUN_SUFFIXES) {
    if (head.length - suffix.length < 3 || !head.endsWith(suffix)) continue
    const stem = head.slice(0, head.length - suffix.length)
    // 施动 -er / 阴性 -in 要求词干可识别，避免 Fenster → fenst+er
    if ((suffix === 'er' || suffix === 'in') && !opts.lemmaSet?.has(stem) && !opts.stems?.has(stem)) continue
    pushStem(rest.slice(0, rest.length - suffix.length))
    segments.push({ text: rest.slice(rest.length - suffix.length), kind: 'noun-suffix', label, gender })
    return segments
  }

  // 复数词尾：全词不是词库词、去词尾后是词库词（Kindern → Kind + ern）
  if (opts.lemmaSet && !opts.lemmaSet.has(head)) {
    for (const ending of ['ern', 'nen', 'en', 'er', 'es', 'e', 'n', 's']) {
      if (head.length - ending.length < 3 || !head.endsWith(ending)) continue
      const base = head.slice(0, head.length - ending.length)
      if (!opts.lemmaSet.has(base)) continue
      pushStem(rest.slice(0, rest.length - ending.length), { gender: opts.genders?.get(base) })
      segments.push({ text: rest.slice(rest.length - ending.length), kind: 'plural', label: '复数词尾' })
      return segments
    }
  }

  pushStem(rest)
  return segments
}

// Wortweg 练习小游戏：单词连线、可用例句、补缺、听音组句
// 纯逻辑模块，不依赖任何 UI 或网络
import {
  shuffle,
  transcribed,
  nounPhrase,
  type ExEntry,
} from './exercises'

// ---------------------------------------------------------------------------
// 1. 单词连线（Word matching）
// ---------------------------------------------------------------------------

export interface MatchPair {
  id: string
  german: string
  zh: string
}

/**
 * 去重并清洗连线用词对。
 * - 以可见的 german 字符串（trim 后）作为身份，保留首次出现者
 * - 丢弃 german 或 zh 为空的项
 * - 丢弃与已保留词对 zh（trim 后）冲突的后续项，保证右列答案唯一
 * - id 按保留顺序递增分配
 */
export function uniqueMatchPairs(
  entries: { german: string; zh: string }[]
): MatchPair[] {
  const kept: MatchPair[] = []
  const seenGerman = new Set<string>()
  const seenZh = new Set<string>()
  for (const e of entries) {
    const german = e.german.trim()
    const zh = e.zh.trim()
    if (!german || !zh) continue
    if (seenGerman.has(german)) continue
    if (seenZh.has(zh)) continue
    seenGerman.add(german)
    seenZh.add(zh)
    kept.push({ id: String(kept.length), german, zh })
  }
  return kept
}

/** 目标每轮 5–8 对；不足时用较短列表，少于 2 对则无法成轮 */
export function matchRoundSize(availableCount: number): number {
  if (availableCount >= 8) return 8
  if (availableCount >= 5) return availableCount
  if (availableCount >= 2) return availableCount
  return 0
}

export interface MatchRound {
  pairs: MatchPair[]
  left: MatchPair[]
  right: string[]
}

/**
 * 生成一轮连线题。
 * - 从未用过的词对中抽取（若全部用过则回收完整去重列表）
 * - 左列为词对（打乱），右列为中文（独立打乱）
 * - 不修改传入数组
 */
export function makeMatchRound(
  pairs: MatchPair[],
  usedIds?: Iterable<string>
): MatchRound | null {
  const used = new Set(usedIds ?? [])
  let eligible = pairs.filter((p) => !used.has(p.id))
  // 剩余不足一轮（少于 2 对）时回收全部词对，避免卡在无法出题的状态
  if (matchRoundSize(eligible.length) === 0) eligible = pairs.slice()
  const size = matchRoundSize(eligible.length)
  if (size === 0) return null
  const drawn = shuffle(eligible).slice(0, size)
  // 同一中文（如 sagen / sprechen 都是「说」）每轮只保留一对：
  // 右列是字符串无法区分两个「说」，否则点一个会把两格都锁死或重复计数。
  const seenZh = new Set<string>()
  const unique = drawn.filter((p) => {
    const zh = p.zh.trim()
    if (!zh || seenZh.has(zh)) return false
    seenZh.add(zh)
    return true
  })
  if (unique.length < 2) return null
  const left = shuffle(unique.slice())
  const right = shuffle(unique.map((p) => p.zh))
  return { pairs: unique, left, right }
}

/** 判定一次连线选择：两侧都选了且构成一对才正确 */
export function gradeMatch(
  selectedGerman: string | null,
  selectedZh: string | null,
  pairs: MatchPair[]
): 'correct' | 'wrong' | 'incomplete' {
  if (!selectedGerman || !selectedZh) return 'incomplete'
  const ok = pairs.some((p) => p.german === selectedGerman && p.zh === selectedZh)
  return ok ? 'correct' : 'wrong'
}

/** 连线键盘快捷键：左列数字键 1–8、自上而下；右列字母键（德式 QWERTZ 顶排）。 */
export const MATCH_LEFT_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8'] as const
export const MATCH_RIGHT_KEYS = ['q', 'w', 'e', 'r', 't', 'z', 'u', 'i'] as const

/** 把一次按键解析为某列的第几项；不在映射内或越界返回 null。 */
export function matchKeySelection(
  key: string,
  leftCount: number,
  rightCount: number,
): { side: 'de' | 'zh'; index: number } | null {
  const k = key.toLowerCase()
  const li = (MATCH_LEFT_KEYS as readonly string[]).indexOf(k)
  if (li >= 0 && li < leftCount) return { side: 'de', index: li }
  const ri = (MATCH_RIGHT_KEYS as readonly string[]).indexOf(k)
  if (ri >= 0 && ri < rightCount) return { side: 'zh', index: ri }
  return null
}

// ---------------------------------------------------------------------------
// 2. 可用例句（Usable example sentences）
// ---------------------------------------------------------------------------

export interface PracticeSentence {
  de: string
  zh?: string
  audioName?: string
  sourceDeckId?: string
}

/** 含可选 deck 来源字段的词条形状 */
type SentenceEntry = Pick<ExEntry, 'german' | 'example' | 'examples'> & {
  sourceDeckId?: string
}

/**
 * 取词条中第一条可用例句，绝不凭空造句。
 * - 优先按顺序使用 examples 中 de 非空的项
 * - 否则回退到 example（非空时）
 * - 仅当所选例句带 audioName 时才附带 audioName
 * - 仅当词条带 sourceDeckId 且所选例句带 audioName 时才附带 sourceDeckId（音频属于卡组本地资源）
 */
export function firstUsableSentence(
  entry: SentenceEntry
): PracticeSentence | null {
  const deckId = entry.sourceDeckId
  const candidates: { de: string; zh?: string; audioName?: string }[] = []
  if (entry.examples) {
    for (const ex of entry.examples) {
      if (ex && typeof ex.de === 'string' && ex.de.trim()) {
        candidates.push({ de: ex.de, zh: ex.zh, audioName: ex.audioName })
      }
    }
  }
  if (candidates.length === 0 && entry.example && entry.example.trim()) {
    candidates.push({ de: entry.example })
  }
  const chosen = candidates[0]
  if (!chosen) return null
  const sentence: PracticeSentence = { de: chosen.de }
  if (chosen.zh) sentence.zh = chosen.zh
  if (chosen.audioName) sentence.audioName = chosen.audioName
  if (deckId && chosen.audioName) sentence.sourceDeckId = deckId
  return sentence
}

/** 过滤出至少有一条可用例句的词条 */
export function entriesWithSentences<
  T extends SentenceEntry
>(entries: T[]): T[] {
  return entries.filter((e) => firstUsableSentence(e) !== null)
}

// ---------------------------------------------------------------------------
// 3. 补缺（Cloze）
// ---------------------------------------------------------------------------

/** 需要避开的功能词（介词、冠词、代词、助动词、连词等），小写比较 */
const FUNCTION_WORDS: ReadonlySet<string> = new Set(
  (
    'der die das den dem des ' +
    'ein eine eines einem einen einer ' +
    'ich du er sie es wir ihr man ' +
    'mich dich uns euch ' +
    'mir dir ' +
    'mein meine meiner meinem meinen meines ' +
    'dein deine ' +
    'sein seine ' +
    'ihr ihre ' +
    'unser unsere ' +
    'euer eure ' +
    'und oder aber denn sondern ' +
    'in an auf aus bei mit nach zu von für über unter vor hinter neben durch ohne um gegen anstatt trotz während wegen ' +
    'ist sind war waren bin bist seid sein ' +
    'hat haben hatte hatten ' +
    'wird werden wurde wurden ' +
    'nicht nur auch noch schon ' +
    'als wie wenn weil dass ' +
    'am im zur zum vom'
  )
    .split(/\s+/)
    .filter(Boolean)
)

/** 按空白切分为 token，保留标点，丢弃空 token */
export function tokenizeSentence(sentence: string): string[] {
  return sentence.split(/\s+/).filter((t) => t.length > 0)
}

/** 去掉首尾标点（保留内部连字符、撇号、ß、变音符号），仅用于查找比较 */
export function wordKey(token: string): string {
  return token.replace(/^[^\p{L}\p{N}]+/u, '').replace(/[^\p{L}\p{N}]+$/u, '')
}

function norm(s: string): string {
  return wordKey(s).toLowerCase()
}

/** 在 tokens 中查找与 phrase（按 wordKey 逐词比较）连续匹配的区间 */
function findSpan(tokens: string[], phrase: string): number[] | null {
  const phraseTokens = tokenizeSentence(phrase)
  if (phraseTokens.length === 0) return null
  const keys = phraseTokens.map(norm)
  for (let i = 0; i + keys.length <= tokens.length; i++) {
    let ok = true
    for (let j = 0; j < keys.length; j++) {
      if (norm(tokens[i + j]) !== keys[j]) {
        ok = false
        break
      }
    }
    if (ok) {
      const span: number[] = []
      for (let j = 0; j < keys.length; j++) span.push(i + j)
      return span
    }
  }
  return null
}

function buildResult(tokens: string[], span: number[]) {
  const blanked = span.map((i) => tokens[i])
  const first = Math.min(...span)
  const last = Math.max(...span)
  const displayTokens = [...tokens.slice(0, first), '＿＿＿', ...tokens.slice(last + 1)]
  return {
    display: displayTokens.join(' '),
    answer: blanked.join(' '),
    blank: blanked.join(' '),
  }
}

/**
 * 构造一道补缺题。
 * 优先挖掉目标词组本身，其次名词短语核心词，再次单个匹配 token，
 * 最后退化为挖掉一个实义词（最长优先）。绝不凭空造词。
 */
export function buildCloze(
  sentence: string,
  targetGerman: string
): { display: string; answer: string; blank: string } | null {
  const tokens = tokenizeSentence(sentence)
  if (tokens.length === 0) return null

  const target = targetGerman.trim()

  // a) 目标词组作为连续 token 序列出现
  if (target) {
    const span = findSpan(tokens, target)
    if (span) return buildResult(tokens, span)
  }

  // b) 名词短语核心词
  const np = target ? nounPhrase(target) : null
  if (np) {
    const span = findSpan(tokens, np.base)
    if (span) return buildResult(tokens, span)
    // c) 单个 token 的 wordKey 等于目标或名词核心词
    const wanted = new Set([norm(target), norm(np.base)].filter(Boolean))
    for (let i = 0; i < tokens.length; i++) {
      if (wanted.has(norm(tokens[i]))) return buildResult(tokens, [i])
    }
  } else if (target) {
    // c) 无名词短语解析时，单个 token 等于目标
    const wanted = norm(target)
    for (let i = 0; i < tokens.length; i++) {
      if (norm(tokens[i]) === wanted) return buildResult(tokens, [i])
    }
  }

  // d) 挖掉一个实义词：非功能词、非空，最长优先，平局取先出现者
  const candidates: { index: number; key: string }[] = []
  for (let i = 0; i < tokens.length; i++) {
    const key = wordKey(tokens[i])
    if (!key) continue
    if (FUNCTION_WORDS.has(key.toLowerCase())) continue
    candidates.push({ index: i, key })
  }
  let pool = candidates
  if (pool.length === 0) {
    // 全是功能词：退化为最长 token
    for (let i = 0; i < tokens.length; i++) {
      const key = wordKey(tokens[i])
      if (!key) continue
      pool.push({ index: i, key })
    }
  }
  if (pool.length === 0) return null
  pool = pool.slice().sort((a, b) => b.key.length - a.key.length || a.index - b.index)
  return buildResult(tokens, [pool[0].index])
}

/** 用 transcribed 判定：大小写敏感，但变音/ß/空格灵活 */
export function gradeCloze(typed: string, answer: string): boolean {
  return transcribed(typed, answer)
}

// ---------------------------------------------------------------------------
// 4. 听音组句（Listen-and-rebuild tiles）
// ---------------------------------------------------------------------------

export interface SentenceTiles {
  tiles: string[]
  answer: string[]
}

/**
 * 把句子拆成可拖拽的词块。
 * - 少于 3 个 token 视为过短，返回 null
 * - tiles 为打乱后的 token，answer 为原始顺序（不修改原数组）
 * - 保证棋盘初始不是已解状态
 */
export function buildSentenceTiles(sentence: string): SentenceTiles | null {
  const tokens = tokenizeSentence(sentence)
  if (tokens.length < 3) return null
  const answer = tokens.slice()
  let tiles = shuffle(tokens.slice())
  if (tiles.length > 1 && tiles.every((t, i) => t === answer[i])) {
    tiles = shuffle(tokens.slice())
    if (tiles.every((t, i) => t === answer[i])) {
      tiles = answer.slice().reverse()
    }
  }
  return { tiles, answer }
}

/** 仅按顺序判定：长度相同且逐位完全相等（含标点） */
export function gradeTileOrder(picked: string[], answer: string[]): boolean {
  if (picked.length !== answer.length) return false
  for (let i = 0; i < answer.length; i++) {
    if (picked[i] !== answer[i]) return false
  }
  return true
}

/** gradeTileOrder 的语义别名：词块是否已完整且顺序正确 */
export function tilesCompleteAndCorrect(
  picked: string[],
  answer: string[]
): boolean {
  return gradeTileOrder(picked, answer)
}


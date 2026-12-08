export type CharacterId =
  | 'anna'
  | 'ben'
  | 'lina'
  | 'max'
  | 'frau-lang'
  | 'lea'
  | 'jonas'
  | 'tom'
  | 'nora'
  | 'you'
  | 'narrator'

export type CharacterAvatarKind = 'face' | 'you' | 'narrator' | 'initial'

export interface CharacterDef {
  id: CharacterId
  displayName: string
  shortZh: string | null
  avatar: {
    kind: CharacterAvatarKind
    fill: string
    accent: string
    hair?: string
  }
}

/** Locked roster order for cover listings. */
export const CHARACTERS: CharacterDef[] = [
  {
    id: 'anna',
    displayName: 'Anna',
    shortZh: '热情开朗的同学，常常先打招呼。',
    avatar: { kind: 'face', fill: '#FED7AA', accent: '#D97706', hair: '#3F2A1D' },
  },
  {
    id: 'ben',
    displayName: 'Ben',
    shortZh: '礼貌稳重的同学，话说得清楚、不急。',
    avatar: { kind: 'face', fill: '#BFDBFE', accent: '#0F766E', hair: '#111827' },
  },
  {
    id: 'lina',
    displayName: 'Lina',
    shortZh: '播客里把事情问清楚的人，条理清楚。',
    avatar: { kind: 'face', fill: '#A7F3D0', accent: '#047857', hair: '#1F2937' },
  },
  {
    id: 'max',
    displayName: 'Max',
    shortZh: '随和的播客搭档，爱聊今天和明天。',
    avatar: { kind: 'face', fill: '#FDE68A', accent: '#B45309', hair: '#78350F' },
  },
  {
    id: 'frau-lang',
    displayName: 'Frau Lang',
    shortZh: '说话比较正式的邻居，对人用 Sie。',
    avatar: { kind: 'face', fill: '#E7E5E4', accent: '#57534E', hair: '#44403C' },
  },
  {
    id: 'lea',
    displayName: 'Lea',
    shortZh: '利落友善的面包店店员。',
    avatar: { kind: 'face', fill: '#FEF3C7', accent: '#92400E', hair: '#78350F' },
  },
  {
    id: 'jonas',
    displayName: 'Jonas',
    shortZh: '轻松的咖啡馆店员，点单问得清楚。',
    avatar: { kind: 'face', fill: '#E7E5E4', accent: '#44403C', hair: '#292524' },
  },
  {
    id: 'tom',
    displayName: 'Tom',
    shortZh: '话不多的公交车司机，办事干脆。',
    avatar: { kind: 'face', fill: '#CBD5E1', accent: '#1E3A8A', hair: '#1F2937' },
  },
  {
    id: 'nora',
    displayName: 'Nora',
    shortZh: '热心路人，指路简单明白。',
    avatar: { kind: 'face', fill: '#E9D5FF', accent: '#6D28D9', hair: '#4C1D95' },
  },
  {
    id: 'you',
    displayName: '你',
    shortZh: null,
    avatar: { kind: 'you', fill: '#E4E4E7', accent: '#71717A' },
  },
  {
    id: 'narrator',
    displayName: '旁白',
    shortZh: null,
    avatar: { kind: 'narrator', fill: 'transparent', accent: '#A1A1AA' },
  },
]

const BY_ID = Object.fromEntries(CHARACTERS.map((c) => [c.id, c])) as Record<CharacterId, CharacterDef>

export type CharacterResolve =
  | { kind: 'roster'; character: CharacterDef }
  | { kind: 'fallback'; label: string; initial: string }

export function characterForSpeaker(
  speaker: string | undefined | null,
  context?: { sceneId?: string | null },
): CharacterResolve {
  const name = (speaker ?? '').trim()
  if (!name || name === '旁白') return { kind: 'roster', character: BY_ID.narrator }
  if (name === '你') return { kind: 'roster', character: BY_ID.you }
  if (name === 'Anna') return { kind: 'roster', character: BY_ID.anna }
  if (name === 'Ben') return { kind: 'roster', character: BY_ID.ben }
  if (name === 'Lina') return { kind: 'roster', character: BY_ID.lina }
  if (name === 'Max') return { kind: 'roster', character: BY_ID.max }
  if (name === 'Frau Lang') return { kind: 'roster', character: BY_ID['frau-lang'] }
  if (name === '司机') return { kind: 'roster', character: BY_ID.tom }
  if (name === '路人') return { kind: 'roster', character: BY_ID.nora }
  if (name === '店员') {
    const scene = (context?.sceneId ?? '').toLowerCase()
    if (scene.includes('cafe')) return { kind: 'roster', character: BY_ID.jonas }
    return { kind: 'roster', character: BY_ID.lea }
  }
  if (name === '收银员' || name === '服务员') return { kind: 'roster', character: BY_ID.jonas }
  if (name === '医生') return { kind: 'roster', character: BY_ID.tom }
  if (name === '前台' || name === '接线员') return { kind: 'roster', character: BY_ID['frau-lang'] }
  if (name === '同事') return { kind: 'roster', character: BY_ID.max }
  const initial = Array.from(name)[0] ?? '?'
  return { kind: 'fallback', label: name, initial }
}

export function displayNameForResolve(r: CharacterResolve): string {
  return r.kind === 'roster' ? r.character.displayName : r.label
}

/** Unique roster characters in locked order from a speaker list. */
export function charactersFromSpeakers(
  speakers: Array<string | undefined | null>,
  context?: { sceneId?: string | null },
): CharacterDef[] {
  const seen = new Set<CharacterId>()
  const out: CharacterDef[] = []
  for (const sp of speakers) {
    const r = characterForSpeaker(sp, context)
    if (r.kind !== 'roster') continue
    if (r.character.id === 'narrator' || r.character.id === 'you') continue
    if (seen.has(r.character.id)) continue
    seen.add(r.character.id)
  }
  for (const c of CHARACTERS) {
    if (seen.has(c.id) && c.id !== 'narrator' && c.id !== 'you') out.push(c)
  }
  return out
}

export function coverCastLine(chars: CharacterDef[]): string | null {
  if (chars.length === 0) return null
  if (chars.length === 1) return `这一课会见到 ${chars[0].displayName}。`
  if (chars.length === 2) return `这一课会见到 ${chars[0].displayName} 和 ${chars[1].displayName}。`
  const head = chars.slice(0, -1).map((c) => c.displayName).join('、')
  const last = chars[chars.length - 1].displayName
  return `这一课会见到 ${head} 和 ${last}。`
}

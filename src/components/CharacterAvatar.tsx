import type { CharacterResolve } from '../data/characters'
import { displayNameForResolve } from '../data/characters'

export default function CharacterAvatar({
  resolve,
  size = 32,
}: {
  resolve: CharacterResolve
  size?: number
}) {
  if (resolve.kind === 'roster' && resolve.character.avatar.kind === 'narrator') {
    return null
  }

  const label = displayNameForResolve(resolve)
  const fill =
    resolve.kind === 'roster' ? resolve.character.avatar.fill : '#E4E4E7'
  const accent =
    resolve.kind === 'roster' ? resolve.character.avatar.accent : '#71717A'
  const hair = resolve.kind === 'roster' ? resolve.character.avatar.hair : undefined
  const kind = resolve.kind === 'roster' ? resolve.character.avatar.kind : 'initial'
  const initial =
    resolve.kind === 'fallback'
      ? resolve.initial
      : kind === 'you'
        ? '你'
        : label.slice(0, 1)

  return (
    <span
      className="char-avatar"
      style={{ width: size, height: size, background: fill, color: accent }}
      aria-hidden
      title={label}
    >
      <svg viewBox="0 0 40 40" width={size} height={size} className="char-avatar-svg">
        <circle cx="20" cy="20" r="20" fill={fill} />
        {kind === 'face' && hair ? (
          <>
            <ellipse cx="20" cy="14" rx="14" ry="10" fill={hair} />
            <circle cx="20" cy="22" r="9" fill="#FDE68A" opacity="0.35" />
            <circle cx="14" cy="22" r="1.6" fill={accent} />
            <circle cx="26" cy="22" r="1.6" fill={accent} />
            <path d="M15 27 Q20 30 25 27" stroke={accent} strokeWidth="1.5" fill="none" strokeLinecap="round" />
          </>
        ) : (
          <text
            x="20"
            y="25"
            textAnchor="middle"
            fontSize="14"
            fontWeight="700"
            fill={accent}
          >
            {initial}
          </text>
        )}
      </svg>
    </span>
  )
}

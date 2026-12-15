import { useEffect, useState } from 'react'

type NoteBlock =
  | { type: 'paragraph'; text: string }
  | { type: 'note'; text: string }
  | { type: 'list'; ordered?: boolean; items: { text: string; children?: unknown[] }[] }
  | { type: 'table'; headers?: string[]; rows?: string[][] }
  | { type: 'image'; appSrc?: string; path?: string; url?: string; alt?: string }
  | { type: string; [k: string]: unknown }

type NoteImage = { appSrc?: string; path?: string; url?: string; alt?: string }

type NoteTable = {
  headers?: string[]
  header?: string[]
  rows?: string[][]
  caption?: string
}

type NoteSection = {
  id: string
  heading?: string
  kind?: string
  body_text?: string
  /** 生成数据里实际是整段字符串（少数旧数据为数组），渲染时统一归一为段落列表 */
  notes_zh?: string | string[]
  blocks?: NoteBlock[]
  tables?: NoteTable[]
  images?: NoteImage[]
}

/** notes_zh 归一：字符串按空行切段、数组取字符串项、其它给空数组（绝不抛错）。 */
export function asStringList(v: unknown): string[] {
  if (Array.isArray(v)) return v.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
  if (typeof v === 'string') return v.split(/\n+/).map((s) => s.trim()).filter(Boolean)
  return []
}

function asArray<T>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : []
}

type NoteLesson = {
  id: string
  title: string
  level?: string
  excerpt?: string
  images?: NoteImage[]
  sections: NoteSection[]
}

function imgSrc(img: NoteImage | undefined): string | null {
  if (!img) return null
  return img.appSrc || img.url || null
}

function renderTable(table: NoteTable, key: string) {
  const headers = asArray<string>(table.headers ?? table.header)
  const rows = asArray<string[]>(table.rows)
  return (
    <div key={key} className="my-3 overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-700">
      {table.caption ? <p className="px-3 pt-2 text-xs text-zinc-500">{table.caption}</p> : null}
      <table className="min-w-full text-left text-sm">
        {headers.length > 0 ? (
          <thead className="bg-zinc-50 dark:bg-zinc-800/60">
            <tr>
              {headers.map((h, i) => (
                <th key={i} className="px-3 py-2 font-semibold text-zinc-700 dark:text-zinc-200">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
        ) : null}
        <tbody>
          {rows.map((row, ri) => (
            <tr key={ri} className="border-t border-zinc-100 dark:border-zinc-800">
              {row.map((cell, ci) => (
                <td key={ci} className="px-3 py-2 align-top text-zinc-700 dark:text-zinc-300">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function renderBlock(block: NoteBlock, key: string) {
  if (!block || typeof block !== 'object') return null
  if (block.type === 'paragraph' || block.type === 'note') {
    const text = String((block as { text?: string }).text ?? '')
    if (!text.trim()) return null
    return (
      <p
        key={key}
        className={
          block.type === 'note'
            ? 'my-2 rounded-lg bg-amber-50 px-3 py-2 text-sm leading-relaxed text-amber-950 dark:bg-amber-950/30 dark:text-amber-100'
            : 'my-2 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300'
        }
      >
        {text}
      </p>
    )
  }
  if (block.type === 'list') {
    const items = asArray<{ text: string }>((block as { items?: unknown }).items)
    const Tag = (block as { ordered?: boolean }).ordered ? 'ol' : 'ul'
    return (
      <Tag key={key} className="my-2 list-inside list-disc space-y-1 text-sm text-zinc-700 dark:text-zinc-300">
        {items.map((it, i) => (
          <li key={i}>{it.text}</li>
        ))}
      </Tag>
    )
  }
  if (block.type === 'table') {
    return renderTable(block as NoteTable, key)
  }
  if (block.type === 'image') {
    const src = imgSrc(block as NoteImage)
    if (!src) return null
    return (
      <img
        key={key}
        src={src}
        alt={(block as NoteImage).alt || ''}
        className="my-3 max-h-[28rem] w-full rounded-lg object-contain"
        loading="lazy"
      />
    )
  }
  return null
}

export default function PasswortNoteReader({ lessonId }: { lessonId: string }) {
  const [lesson, setLesson] = useState<NoteLesson | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    setLesson(null)
    fetch(`/passwort-notes/lessons/${encodeURIComponent(lessonId)}.json`, { cache: 'no-cache' })
      .then(async (res) => {
        if (!res.ok) throw new Error(`加载笔记失败（${res.status}）`)
        return (await res.json()) as NoteLesson
      })
      .then((data) => {
        if (!cancelled) {
          setLesson(data)
          setLoading(false)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : '加载笔记失败')
          setLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [lessonId])

  if (loading) {
    return <p className="mt-4 text-center text-sm text-zinc-500">正在加载走遍德国笔记…</p>
  }
  if (error) {
    return <p className="mt-4 text-center text-sm text-rose-600">{error}</p>
  }
  if (!lesson) return null

  return (
    <article className="mt-4 max-h-[50vh] overflow-y-auto rounded-xl border border-zinc-200 bg-white/70 p-4 text-left dark:border-zinc-700 dark:bg-zinc-900/50">
      <header className="mb-3 border-b border-zinc-100 pb-2 dark:border-zinc-800">
        <p className="text-[11px] font-medium uppercase tracking-wide text-duo">笔记</p>
        <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">{lesson.title}</h2>
        {lesson.excerpt ? <p className="mt-1 text-xs text-zinc-500">{lesson.excerpt}</p> : null}
      </header>

      {(asArray<NoteImage>(lesson.images)).map((img, i) => {
        const src = imgSrc(img)
        return src ? (
          <img key={`top-${i}`} src={src} alt={img.alt || ''} className="mb-3 max-h-64 w-full rounded-lg object-contain" />
        ) : null
      })}

      {asArray<NoteSection>(lesson.sections).map((sec) => (
        <section key={sec.id} className="mb-4">
          {sec.heading ? (
            <h3 className="mb-2 text-sm font-semibold text-zinc-800 dark:text-zinc-100">{sec.heading}</h3>
          ) : null}
          {asStringList(sec.notes_zh).map((n, i) => (
            <p key={`nz-${i}`} className="mb-2 text-xs leading-relaxed text-zinc-500">
              {n}
            </p>
          ))}
          {asArray<NoteBlock>(sec.blocks).map((b, i) => renderBlock(b, `${sec.id}-b-${i}`))}
          {asArray<NoteTable>(sec.tables).map((tb, i) => renderTable(tb, `${sec.id}-t-${i}`))}
          {asArray<NoteImage>(sec.images).map((img, i) => {
            const src = imgSrc(img)
            return src ? (
              <img
                key={`${sec.id}-img-${i}`}
                src={src}
                alt={img.alt || ''}
                className="my-3 max-h-[28rem] w-full rounded-lg object-contain"
                loading="lazy"
              />
            ) : null
          })}
          {!sec.blocks?.length && sec.body_text ? (
            <pre className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
              {sec.body_text}
            </pre>
          ) : null}
        </section>
      ))}
    </article>
  )
}

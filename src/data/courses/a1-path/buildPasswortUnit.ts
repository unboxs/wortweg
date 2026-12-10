/**
 * Deterministic helpers for Passwort Deutsch (走遍德国) garden → course units.
 * Unit JSON under ./units/pd-a1-*.json was generated from GermanGarden A1 Lektion 1–3
 * using vocab/phrases overlays — do not invent lemmas here.
 */
import type { CourseItem, CourseUnit } from '../types'
import lessonsMeta from '../../garden/lessons_l1_l3_meta.json'

export type PasswortLessonMeta = {
  lesson_id: string
  lektion: number
  teil: number
  title: string
  short_title: string
  topic?: string
  excerpt: string
}

export const PASSWORT_L1_L3_META = lessonsMeta as PasswortLessonMeta[]

export function passwortUnitId(lessonId: string): string {
  return `pd-${lessonId}`
}

export function shortTitleFromMeta(meta: PasswortLessonMeta): string {
  return meta.short_title || meta.topic || meta.title
}

/** Cap items for a words unit (preview rule). */
export function capUnitItems(items: CourseItem[], max = 20): CourseItem[] {
  return items.slice(0, Math.min(max, Math.max(items.length, 0)))
}

export function isPasswortUnitId(id: string): boolean {
  return /^pd-(a1|a2|b1)-l\d+-\d+$/.test(id)
}

export function shouldOfferVerbQuest(unit: CourseUnit): boolean {
  return (
    unit.id === 'pd-a1-l1-6' ||
    unit.id === 'pd-a1-l1-7' ||
    unit.id === 'pd-a1-l3-2' ||
    unit.id === 'a1-practice-review'
  )
}

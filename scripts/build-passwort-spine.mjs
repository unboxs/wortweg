#!/usr/bin/env node
/**
 * Build Passwort course spine from public/passwort-notes/index.json
 * Run: node scripts/build-passwort-spine.mjs
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(__dirname, '..')
const indexPath = resolve(repoRoot, 'public/passwort-notes/index.json')
const index = JSON.parse(readFileSync(indexPath, 'utf-8'))
const lessons = index.lessons
if (!Array.isArray(lessons) || lessons.length !== 184) {
  throw new Error(`expected 184 lessons, got ${lessons?.length}`)
}

const EXTRA_IDS = [
  'a1-01-greetings','a1-02-courtesy','a1-03-pronouns','a1-04-questions',
  'a1-05-particles','a1-06-time','a1-07-family','a1-08-verbs',
  'a1-09-food','a1-10-modals','a1-11-home','a1-12-weekdays',
  'a1-skill-spell','a1-skill-numbers','a1-practice-match','a1-practice-translate','a1-practice-sentences',
  'a1-scene-greeting','a1-scene-directions','a1-scene-cafe','a1-scene-bakery',
  'a1-scene-bus','a1-scene-supermarket','a1-scene-restaurant',
  'a1-practice-review',
]

function stripTitle(title) {
  return String(title || '')
    .replace(/^Lektion\s+\d+-\d+\s+/i, '')
    .replace(/^Lektion\s+\d+\s*[:·—-]\s*/i, '')
    .trim()
}


function loadPracticeItems(lessonId) {
  const practicePath = resolve(repoRoot, 'public/passwort-notes/practice', lessonId + '.json')
  try {
    const data = JSON.parse(readFileSync(practicePath, 'utf-8'))
    return Array.isArray(data.items) ? data.items : []
  } catch {
    return []
  }
}

const pdUnits = lessons.map((lesson, i) => {
  const rawTitle = lesson.title || ''
  const topic = lesson.topic || ''
  const title = topic || stripTitle(rawTitle) || rawTitle
  const hook = lesson.excerpt || topic || rawTitle
  const unitId = lesson.unitId || `pd-${lesson.id}`
  return {
    id: unitId,
    order: i + 1,
    title,
    hook,
    tip: `本课整理自走遍德国笔记：${rawTitle || title}`,
    recap: `你完成本课《${title}》的笔记阅读与词句练习。`,
    goal: `读完笔记并掌握本课核心词句（${title}）`,
    grammarFocus: `走遍德国 ${lesson.level || ''} Lektion ${lesson.lektion}-${lesson.teil}`.trim(),
    kind: 'words',
    noteLessonId: lesson.id,
    practiceRemote: true,
    items: [],
  }
})

const lektionMap = new Map()
for (const lesson of lessons) {
  const lek = Number(lesson.lektion)
  const unitId = lesson.unitId || `pd-${lesson.id}`
  if (!lektionMap.has(lek)) lektionMap.set(lek, [])
  lektionMap.get(lek).push(unitId)
}

const sections = []
for (let i = 1; i <= 30; i++) {
  sections.push({
    id: `stop-${i}`,
    title: `第 ${i} 站 · 走遍德国 Lektion ${i}`,
    unitIds: lektionMap.get(i) || [],
  })
}

const THEME_IDS = EXTRA_IDS.slice(0, 12)
const BASIC_IDS = EXTRA_IDS.slice(12, 17)
const SCENE_IDS = EXTRA_IDS.slice(17, 24)
const REVIEW_IDS = EXTRA_IDS.slice(24, 25)
sections.push({ id: 'stop-31', title: '第 31 站 · 生活主题词', unitIds: THEME_IDS })
sections.push({ id: 'stop-32', title: '第 32 站 · 基本功', unitIds: BASIC_IDS })
sections.push({ id: 'stop-33', title: '第 33 站 · 生活场景', unitIds: SCENE_IDS })
sections.push({ id: 'stop-34', title: '第 34 站 · 巩固', unitIds: REVIEW_IDS })

const pdIds = pdUnits.map((u) => u.id)
const allUnitIds = [...pdIds, ...EXTRA_IDS]
const courseMeta = {
  id: 'a1-path',
  level: 'A1',
  title: '走遍德国',
  shortTitle: '走遍德国',
  description:
    '以《走遍德国》Lektion 1–30（A1/A2/B1）完整笔记为脊梁，再衔接生活主题词、基本功、生活场景与巩固。笔记来自 GermanGarden / 沪江走遍德国，私人学习。',
  units: allUnitIds,
  sections,
}

const genDir = resolve(repoRoot, 'src/data/courses/a1-path/generated')
mkdirSync(genDir, { recursive: true })
writeFileSync(resolve(genDir, 'passwort-units.json'), JSON.stringify(pdUnits, null, 2) + '\n')
const metaJson = JSON.stringify(courseMeta, null, 2) + '\n'
writeFileSync(resolve(genDir, 'course-meta.json'), metaJson)
writeFileSync(resolve(repoRoot, 'src/data/courses/a1-path/course.json'), metaJson)

console.log('pd units', pdUnits.length)
console.log('extra', EXTRA_IDS.length)
console.log('total units', allUnitIds.length)
console.log('sections', sections.length)
console.log('lektion coverage', [...lektionMap.keys()].sort((a,b)=>a-b).join(','))

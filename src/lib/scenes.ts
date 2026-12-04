// 生活场景：练习题只从该场景对话生成，不高亮造句，也不改锁定文案。
import type { Scene, SceneLine, ScenePhrase, SceneStep } from '../data/scenes'
import { lineById } from '../data/scenes'
import {
  buildCloze,
  buildSentenceTiles,
  uniqueMatchPairs,
  type MatchPair,
  type PracticeSentence,
} from './practice-games'

export const SCENE_STEPS: SceneStep[] = ['cover', 'dialogue', 'phrases', 'practice', 'recap']

export function nextSceneStep(step: SceneStep): SceneStep | null {
  const i = SCENE_STEPS.indexOf(step)
  if (i < 0 || i >= SCENE_STEPS.length - 1) return null
  return SCENE_STEPS[i + 1]
}

export function prevSceneStep(step: SceneStep): SceneStep | null {
  const i = SCENE_STEPS.indexOf(step)
  if (i <= 0) return null
  return SCENE_STEPS[i - 1]
}

/** 词条展示德语：去掉尾部省略号，便于跟读/朗读。 */
export function speakablePhrase(de: string): string {
  return de.replace(/[…\.．]{1,}$/u, '').replace(/\s+$/u, '').trim()
}

export function sceneMatchPairs(scene: Scene): MatchPair[] {
  return uniqueMatchPairs(scene.phrases.map((p) => ({ german: p.de, zh: p.zh })))
}

export type SceneClozeItem = {
  kind: 'cloze'
  phraseId: string
  sentence: PracticeSentence
  display: string
  answer: string
  hint: string
}

export type SceneListenItem = {
  kind: 'listen'
  lineId: string
  sentence: PracticeSentence
  tiles: string[]
  answer: string[]
}

export type ScenePracticeItem = SceneClozeItem | SceneListenItem

/** 补缺：每条目标短语挖它所在的对话句，绝不另造句子。 */
export function sceneClozeItems(scene: Scene): SceneClozeItem[] {
  const out: SceneClozeItem[] = []
  for (const phrase of scene.phrases) {
    const line = lineById(scene, phrase.lineId)
    if (!line) continue
    const target = phrase.highlight.trim() || speakablePhrase(phrase.de)
    const cloze = buildCloze(line.de, target)
    if (!cloze) continue
    out.push({
      kind: 'cloze',
      phraseId: phrase.id,
      sentence: { de: line.de },
      display: cloze.display,
      answer: cloze.answer,
      hint: phrase.zh,
    })
  }
  return out
}

/** 组句：只用本场景对话句；过短句由 buildSentenceTiles 自然丢弃。 */
export function sceneListenItems(scene: Scene): SceneListenItem[] {
  const out: SceneListenItem[] = []
  for (const line of scene.lines) {
    const tiles = buildSentenceTiles(line.de)
    if (!tiles) continue
    out.push({
      kind: 'listen',
      lineId: line.id,
      sentence: { de: line.de },
      tiles: tiles.tiles,
      answer: tiles.answer,
    })
  }
  return out
}

/** 练一练队列：连线在 UI 里单独一轮；这里只放补缺 + 组句。 */
export function scenePracticeQueue(scene: Scene): ScenePracticeItem[] {
  return [...sceneClozeItems(scene), ...sceneListenItems(scene)]
}

/** 断言练习句全部来自该场景对话（测试用）。 */
export function practiceSentencesFromSceneOnly(scene: Scene, sentences: string[]): boolean {
  const allowed = new Set(scene.lines.map((l) => l.de))
  return sentences.every((s) => allowed.has(s))
}

/**
 * 在原句中定位高亮片段（大小写敏感优先，失败再忽略大小写）。
 * 返回切分后的 before / match / after；找不到则 match 为空。
 */
export function splitHighlight(line: string, highlight: string): { before: string; match: string; after: string } {
  const needle = highlight.trim()
  if (!needle) return { before: line, match: '', after: '' }
  const exact = line.indexOf(needle)
  if (exact >= 0) {
    return {
      before: line.slice(0, exact),
      match: line.slice(exact, exact + needle.length),
      after: line.slice(exact + needle.length),
    }
  }
  const lowerLine = line.toLocaleLowerCase('de')
  const lowerNeedle = needle.toLocaleLowerCase('de')
  const i = lowerLine.indexOf(lowerNeedle)
  if (i < 0) return { before: line, match: '', after: '' }
  return {
    before: line.slice(0, i),
    match: line.slice(i, i + needle.length),
    after: line.slice(i + needle.length),
  }
}

export function phraseSourceLine(scene: Scene, phrase: ScenePhrase): SceneLine | undefined {
  return lineById(scene, phrase.lineId)
}

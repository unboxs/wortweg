import type { Scene } from './types'
import { GREETING_SCENE } from './greeting'
import { BAKERY_SCENE } from './bakery'

export type { Scene, SceneLine, ScenePhrase, SceneStep } from './types'
export { GREETING_SCENE } from './greeting'
export { BAKERY_SCENE } from './bakery'

/** 学习模式「生活场景」入口用的有序列表。 */
export const SCENES: Scene[] = [GREETING_SCENE, BAKERY_SCENE]

export function sceneById(id: string | undefined | null): Scene | undefined {
  if (!id) return undefined
  return SCENES.find((s) => s.id === id)
}

export function lineById(scene: Scene, lineId: string) {
  return scene.lines.find((l) => l.id === lineId)
}

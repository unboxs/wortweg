import type { Scene } from './types'
import { GREETING_SCENE } from './greeting'
import { BAKERY_SCENE } from './bakery'
import { CAFE_SCENE } from './cafe'
import { DIRECTIONS_SCENE } from './directions'
import { BUS_SCENE } from './bus'

export type { Scene, SceneLine, ScenePhrase, SceneStep } from './types'
export { GREETING_SCENE } from './greeting'
export { BAKERY_SCENE } from './bakery'
export { CAFE_SCENE } from './cafe'
export { DIRECTIONS_SCENE } from './directions'
export { BUS_SCENE } from './bus'

/** 学习模式「生活场景」入口用的有序列表。 */
export const SCENES: Scene[] = [
  GREETING_SCENE,
  BAKERY_SCENE,
  CAFE_SCENE,
  DIRECTIONS_SCENE,
  BUS_SCENE,
]

export function sceneById(id: string | undefined | null): Scene | undefined {
  if (!id) return undefined
  return SCENES.find((s) => s.id === id)
}

export function lineById(scene: Scene, lineId: string) {
  return scene.lines.find((l) => l.id === lineId)
}

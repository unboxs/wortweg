import type { Scene } from './types'
import { GREETING_SCENE } from './greeting'
import { BAKERY_SCENE } from './bakery'
import { CAFE_SCENE } from './cafe'
import { DIRECTIONS_SCENE } from './directions'
import { BUS_SCENE } from './bus'
import { SUPERMARKET_SCENE } from './supermarket'
import { RESTAURANT_SCENE } from './restaurant'
import { DOCTOR_SCENE } from './doctor'
import { HOTEL_SCENE } from './hotel'
import { OFFICE_SCENE } from './office'
import { APPOINTMENT_SCENE } from './appointment'

export type { Scene, SceneLine, ScenePhrase, SceneStep } from './types'
export { GREETING_SCENE } from './greeting'
export { BAKERY_SCENE } from './bakery'
export { CAFE_SCENE } from './cafe'
export { DIRECTIONS_SCENE } from './directions'
export { BUS_SCENE } from './bus'
export { SUPERMARKET_SCENE } from './supermarket'
export { RESTAURANT_SCENE } from './restaurant'
export { DOCTOR_SCENE } from './doctor'
export { HOTEL_SCENE } from './hotel'
export { OFFICE_SCENE } from './office'
export { APPOINTMENT_SCENE } from './appointment'

/** 学习模式原有 5 个核心场景。 */
export const SCENES: Scene[] = [
  GREETING_SCENE,
  BAKERY_SCENE,
  CAFE_SCENE,
  DIRECTIONS_SCENE,
  BUS_SCENE,
]

/** 扩展后的全量课程场景（A1 / A2 / B1 共 11 个场景）。 */
export const ALL_SCENES: Scene[] = [
  ...SCENES,
  SUPERMARKET_SCENE,
  RESTAURANT_SCENE,
  DOCTOR_SCENE,
  HOTEL_SCENE,
  OFFICE_SCENE,
  APPOINTMENT_SCENE,
]

export function sceneById(id: string | undefined | null): Scene | undefined {
  if (!id) return undefined
  return ALL_SCENES.find((s) => s.id === id)
}

export function lineById(scene: Scene, lineId: string) {
  return scene.lines.find((l) => l.id === lineId)
}

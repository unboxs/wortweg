import type { Scene } from './types'

export const DOCTOR_SCENE: Scene = {
  id: 'doctor',
  title: '在诊所看病',
  hook: '你突然发烧嗓子疼，去社区诊所看医生。',
  tip: '表达哪里疼常用 Mir tut der Kopf weh / Ich habe Halsschmerzen。看病时记得带医保卡 (Versichertenkarte)。',
  recap: '你现在能用德语描述发烧和疼痛症状，并听懂医生的用药建议。',
  lines: [
    { id: 'dc1', speaker: '医生', de: 'Guten Tag! Was fehlt Ihnen denn?' },
    { id: 'dc2', speaker: '你', de: 'Ich habe seit gestern Fieber und Halsschmerzen.' },
    { id: 'dc3', speaker: '医生', de: 'Haben Sie auch Husten oder Kopfschmerzen?' },
    { id: 'dc4', speaker: '你', de: 'Ja, mein Kopf tut mir ziemlich weh.' },
    { id: 'dc5', speaker: '医生', de: 'Ich schreibe Ihnen ein Rezept für die Apotheke.' },
    { id: 'dc6', speaker: '你', de: 'Muss ich die Tabletten oft nehmen?' },
    { id: 'dc7', speaker: '医生', de: 'Nehmen Sie morgens und abends eine Tablette nach dem Essen.' },
    { id: 'dc8', speaker: '你', de: 'Vielen Dank, Herr Doktor!' },
  ],
  phrases: [
    { id: 'dcp1', de: 'Was fehlt Ihnen?', zh: '您哪里不舒服？', lineId: 'dc1', highlight: 'Was fehlt Ihnen' },
    { id: 'dcp2', de: 'seit gestern', zh: '从昨天起', lineId: 'dc2', highlight: 'seit gestern' },
    { id: 'dcp3', de: 'Fieber und Halsschmerzen', zh: '发烧和嗓子疼', lineId: 'dc2', highlight: 'Fieber und Halsschmerzen' },
    { id: 'dcp4', de: 'tut mir weh', zh: '我……疼', lineId: 'dc4', highlight: 'tut mir' },
    { id: 'dcp5', de: 'ein Rezept', zh: '一张处方', lineId: 'dc5', highlight: 'ein Rezept' },
    { id: 'dcp6', de: 'die Apotheke', zh: '药店', lineId: 'dc5', highlight: 'die Apotheke' },
    { id: 'dcp7', de: 'die Tablette', zh: '药片', lineId: 'dc7', highlight: 'Tablette' },
    { id: 'dcp8', de: 'nach dem Essen', zh: '饭后', lineId: 'dc7', highlight: 'nach dem Essen' },
  ],
}

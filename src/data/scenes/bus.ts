import type { Scene } from './types'

/** 场景 5：坐公交车 —— 锁定文案，勿改德语或释义。 */
export const BUS_SCENE: Scene = {
  id: 'bus',
  title: '坐公交车',
  hook: '你在公交车上，向司机买一张去火车站的票。',
  tip: '对司机用 Sie。买票时听清是单程还是往返。',
  recap: '你现在可以在公交车上用德语买一张单程票。',
  lines: [
    { id: 'b1', speaker: '司机', de: 'Guten Tag! Wohin möchten Sie?' },
    { id: 'b2', speaker: '你', de: 'Eine Fahrkarte zum Bahnhof, bitte.' },
    { id: 'b3', speaker: '司机', de: 'Einmal oder hin und zurück?' },
    { id: 'b4', speaker: '你', de: 'Einmal, bitte. Was kostet das?' },
    { id: 'b5', speaker: '司机', de: 'Das macht zwei Euro achtzig.' },
    { id: 'b6', speaker: '你', de: 'Hier, bitte. Danke schön!' },
    { id: 'b7', speaker: '司机', de: 'Bitte schön! Gute Fahrt!' },
  ],
  phrases: [
    { id: 'bp1', de: 'Wohin möchten Sie?', zh: '您要去哪里？', lineId: 'b1', highlight: 'Wohin möchten Sie?' },
    { id: 'bp2', de: 'die Fahrkarte', zh: '车票', lineId: 'b2', highlight: 'Fahrkarte' },
    { id: 'bp3', de: 'zum Bahnhof', zh: '去火车站', lineId: 'b2', highlight: 'zum Bahnhof' },
    { id: 'bp4', de: 'Einmal', zh: '单程（一张）', lineId: 'b4', highlight: 'Einmal' },
    { id: 'bp5', de: 'hin und zurück', zh: '往返', lineId: 'b3', highlight: 'hin und zurück' },
    { id: 'bp6', de: 'Was kostet das?', zh: '这要多少钱？', lineId: 'b4', highlight: 'Was kostet das?' },
    { id: 'bp7', de: 'zwei Euro achtzig', zh: '两欧元八十分', lineId: 'b5', highlight: 'zwei Euro achtzig' },
    { id: 'bp8', de: 'Hier, bitte.', zh: '给您。', lineId: 'b6', highlight: 'Hier, bitte.' },
    { id: 'bp9', de: 'Gute Fahrt!', zh: '一路顺风！', lineId: 'b7', highlight: 'Gute Fahrt!' },
  ],
}

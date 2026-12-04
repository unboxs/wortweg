import type { Scene } from './types'

/** 场景 2：在面包店 —— 锁定文案，勿改德语或释义。 */
export const BAKERY_SCENE: Scene = {
  id: 'bakery',
  title: '在面包店',
  hook: '你走进一家德国面包店，想买面包。',
  tip: '在商店里对店员用 Sie（您），不要用 du。',
  recap: '你现在可以在面包店用德语点一条面包和两个小面包卷。',
  lines: [
    { id: 'b1', speaker: '店员', de: 'Guten Morgen! Kann ich Ihnen helfen?' },
    { id: 'b2', speaker: '你', de: 'Ja, ich hätte gern ein Brot und zwei Brötchen, bitte.' },
    { id: 'b3', speaker: '店员', de: 'Hier, bitte. Das macht drei Euro zwanzig.' },
    { id: 'b4', speaker: '你', de: 'Danke schön!' },
    { id: 'b5', speaker: '店员', de: 'Bitte schön! Einen schönen Tag!' },
  ],
  phrases: [
    { id: 'bp1', de: 'Guten Morgen', zh: '早上好', lineId: 'b1', highlight: 'Guten Morgen' },
    { id: 'bp2', de: 'Kann ich Ihnen helfen?', zh: '我可以帮您吗？', lineId: 'b1', highlight: 'Kann ich Ihnen helfen?' },
    { id: 'bp3', de: 'ich hätte gern …', zh: '我想要……（点餐时更礼貌）', lineId: 'b2', highlight: 'ich hätte gern' },
    { id: 'bp4', de: 'das Brot', zh: '面包（一条/大块）', lineId: 'b2', highlight: 'Brot' },
    { id: 'bp5', de: 'das Brötchen', zh: '小面包、面包卷', lineId: 'b2', highlight: 'Brötchen' },
    { id: 'bp6', de: 'Hier, bitte.', zh: '给您。', lineId: 'b3', highlight: 'Hier, bitte.' },
    { id: 'bp7', de: 'Das macht …', zh: '一共是……', lineId: 'b3', highlight: 'Das macht' },
    { id: 'bp8', de: 'drei Euro zwanzig', zh: '三欧元二十分', lineId: 'b3', highlight: 'drei Euro zwanzig' },
    { id: 'bp9', de: 'Danke schön!', zh: '非常感谢！', lineId: 'b4', highlight: 'Danke schön!' },
    { id: 'bp10', de: 'Bitte schön!', zh: '不客气！', lineId: 'b5', highlight: 'Bitte schön!' },
    { id: 'bp11', de: 'Einen schönen Tag!', zh: '祝你今天愉快！', lineId: 'b5', highlight: 'Einen schönen Tag!' },
  ],
}

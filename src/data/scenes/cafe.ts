import type { Scene } from './types'

/** 场景 3：在咖啡馆 —— 锁定文案，勿改德语或释义。 */
export const CAFE_SCENE: Scene = {
  id: 'cafe',
  title: '在咖啡馆',
  hook: '你走进一家咖啡馆，想点一杯咖啡和一块蛋糕。',
  tip: '在咖啡馆对店员用 Sie（您）。',
  recap: '你现在可以在咖啡馆用德语点咖啡和蛋糕，并选择刷卡支付。',
  lines: [
    { id: 'c1', speaker: '店员', de: 'Guten Tag! Was möchten Sie?' },
    { id: 'c2', speaker: '你', de: 'Ich hätte gern einen Kaffee und ein Stück Kuchen, bitte.' },
    { id: 'c3', speaker: '店员', de: 'Mit Milch?' },
    { id: 'c4', speaker: '你', de: 'Ja, bitte. Und ein Wasser.' },
    { id: 'c5', speaker: '店员', de: 'Das macht vier Euro fünfzig. Bar oder mit Karte?' },
    { id: 'c6', speaker: '你', de: 'Mit Karte, bitte. Danke schön!' },
    { id: 'c7', speaker: '店员', de: 'Bitte schön!' },
  ],
  phrases: [
    { id: 'cp1', de: 'Was möchten Sie?', zh: '您想要什么？', lineId: 'c1', highlight: 'Was möchten Sie?' },
    { id: 'cp2', de: 'ich hätte gern …', zh: '我想要……（点餐时更礼貌）', lineId: 'c2', highlight: 'Ich hätte gern' },
    { id: 'cp3', de: 'einen Kaffee', zh: '一杯咖啡', lineId: 'c2', highlight: 'einen Kaffee' },
    { id: 'cp4', de: 'ein Stück Kuchen', zh: '一块蛋糕', lineId: 'c2', highlight: 'ein Stück Kuchen' },
    { id: 'cp5', de: 'Mit Milch?', zh: '要加牛奶吗？', lineId: 'c3', highlight: 'Mit Milch?' },
    { id: 'cp6', de: 'ein Wasser', zh: '一杯水（常这样说）', lineId: 'c4', highlight: 'ein Wasser' },
    { id: 'cp7', de: 'Das macht …', zh: '一共是……', lineId: 'c5', highlight: 'Das macht' },
    { id: 'cp8', de: 'vier Euro fünfzig', zh: '四欧元五十分', lineId: 'c5', highlight: 'vier Euro fünfzig' },
    { id: 'cp9', de: 'Bar oder mit Karte?', zh: '现金还是刷卡？', lineId: 'c5', highlight: 'Bar oder mit Karte?' },
    { id: 'cp10', de: 'mit Karte', zh: '刷卡', lineId: 'c6', highlight: 'Mit Karte' },
    { id: 'cp11', de: 'Danke schön!', zh: '非常感谢！', lineId: 'c6', highlight: 'Danke schön!' },
    { id: 'cp12', de: 'Bitte schön!', zh: '不客气！', lineId: 'c7', highlight: 'Bitte schön!' },
  ],
}

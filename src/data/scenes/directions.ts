import type { Scene } from './types'

/** 场景 4：问路 —— 锁定文案，勿改德语或释义。 */
export const DIRECTIONS_SCENE: Scene = {
  id: 'directions',
  title: '问路',
  hook: '你在街上，想去火车站，向路人问路。',
  tip: '问路时先说 Entschuldigung，对陌生人用 Sie。',
  recap: '你现在可以问路去火车站，听懂“直行”和“左转”。',
  lines: [
    { id: 'd1', speaker: '你', de: 'Entschuldigung! Wo ist der Bahnhof, bitte?' },
    { id: 'd2', speaker: '路人', de: 'Gehen Sie geradeaus, dann links.' },
    { id: 'd3', speaker: '你', de: 'Ist es weit?' },
    { id: 'd4', speaker: '路人', de: 'Nein, nur fünf Minuten. An der Ampel links.' },
    { id: 'd5', speaker: '你', de: 'Vielen Dank!' },
    { id: 'd6', speaker: '路人', de: 'Gern geschehen!' },
  ],
  phrases: [
    { id: 'dp1', de: 'Entschuldigung!', zh: '打扰一下；对不起', lineId: 'd1', highlight: 'Entschuldigung!' },
    { id: 'dp2', de: 'Wo ist …?', zh: '……在哪里？', lineId: 'd1', highlight: 'Wo ist' },
    { id: 'dp3', de: 'der Bahnhof', zh: '火车站', lineId: 'd1', highlight: 'der Bahnhof' },
    { id: 'dp4', de: 'geradeaus', zh: '一直走；直行', lineId: 'd2', highlight: 'geradeaus' },
    { id: 'dp5', de: 'dann links', zh: '然后左转', lineId: 'd2', highlight: 'dann links' },
    { id: 'dp6', de: 'Ist es weit?', zh: '远吗？', lineId: 'd3', highlight: 'Ist es weit?' },
    { id: 'dp7', de: 'fünf Minuten', zh: '五分钟', lineId: 'd4', highlight: 'fünf Minuten' },
    { id: 'dp8', de: 'an der Ampel', zh: '在红绿灯那儿', lineId: 'd4', highlight: 'An der Ampel' },
    { id: 'dp9', de: 'Vielen Dank!', zh: '非常感谢！', lineId: 'd5', highlight: 'Vielen Dank!' },
    { id: 'dp10', de: 'Gern geschehen!', zh: '不客气！（别人道谢时）', lineId: 'd6', highlight: 'Gern geschehen!' },
  ],
}

import type { Scene } from './types'

export const OFFICE_SCENE: Scene = {
  id: 'office',
  title: '办公室协调日程',
  hook: '你在公司和同事讨论项目进度，并敲定下一次团队会议的时间。',
  tip: '提出礼貌建议常用 Könnten wir …? 或 Ich schlage vor, dass …（第二虚拟式与建议句式）。',
  recap: '你现在可以在德语职场中沟通任务截止时间、解释原因并约定会议。',
  lines: [
    { id: 'of1', speaker: '同事', de: 'Hast du kurz Zeit? Wir müssen über das Projekt sprechen.' },
    { id: 'of2', speaker: '你', de: 'Ja, natürlich. Worum geht es genau?' },
    { id: 'of3', speaker: '同事', de: 'Der Kunde braucht den Bericht schon am Donnerstag.' },
    { id: 'of4', speaker: '你', de: 'Das ist ziemlich knapp, aber ich schaffe das bis Mittwochabend.' },
    { id: 'of5', speaker: '同事', de: 'Super! Könnten wir morgen früh eine kurze Besprechung machen?' },
    { id: 'of6', speaker: '你', de: 'Morgen um neun passt mir gut. Ich schicke dir eine Einladung.' },
    { id: 'of7', speaker: '同事', de: 'Perfekt, dann sehen wir uns morgen im Konferenzraum.' },
  ],
  phrases: [
    { id: 'ofp1', de: 'Hast du kurz Zeit?', zh: '你现在方便聊一下吗？', lineId: 'of1', highlight: 'Hast du kurz Zeit?' },
    { id: 'ofp2', de: 'Worum geht es?', zh: '具体是什么事？', lineId: 'of2', highlight: 'Worum geht es' },
    { id: 'ofp3', de: 'der Bericht', zh: '报告', lineId: 'of3', highlight: 'Bericht' },
    { id: 'ofp4', de: 'ziemlich knapp', zh: '时间相当紧张', lineId: 'of4', highlight: 'ziemlich knapp' },
    { id: 'ofp5', de: 'ich schaffe das', zh: '我能搞定/按时完成', lineId: 'of4', highlight: 'ich schaffe das' },
    { id: 'ofp6', de: 'eine Besprechung machen', zh: '开一次会', lineId: 'of5', highlight: 'eine Besprechung machen' },
    { id: 'ofp7', de: 'passt mir gut', zh: '对我来说时间合适', lineId: 'of6', highlight: 'passt mir gut' },
    { id: 'ofp8', de: 'der Konferenzraum', zh: '会议室', lineId: 'of7', highlight: 'Konferenzraum' },
  ],
}

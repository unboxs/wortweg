import type { Scene } from './types'

export const APPOINTMENT_SCENE: Scene = {
  id: 'appointment',
  title: '电话预约与改期',
  hook: '你打电话给市政办事处（Bürgeramt），需要把原来的预约往后推迟两天。',
  tip: '德语预约的核心动词搭配：einen Termin vereinbaren（约时间）、verschieben（改期）、absagen（取消）。',
  recap: '你现在能用德语在电话中礼貌说明来意、更改预约时间并再次确认。',
  lines: [
    { id: 'ap1', speaker: '接线员', de: 'Bürgeramt Mitte, guten Tag. Was kann ich für Sie tun?' },
    { id: 'ap2', speaker: '你', de: 'Guten Tag. Ich habe am Dienstag einen Termin, muss ihn aber verschieben.' },
    { id: 'ap3', speaker: '接线员', de: 'Kein Problem. Auf welchen Tag möchten Sie ihn verlegen?' },
    { id: 'ap4', speaker: '你', de: 'Hätten Sie am Donnerstagvormittag noch etwas frei?' },
    { id: 'ap5', speaker: '接线员', de: 'Ja, um zehn Uhr dreißig wäre ein Termin frei.' },
    { id: 'ap6', speaker: '你', de: 'Das passt wunderbar. Vielen Dank für Ihre Hilfe!' },
    { id: 'ap7', speaker: '接线员', de: 'Gern geschehen! Wir schicken Ihnen eine Bestätigung per E-Mail.' },
  ],
  phrases: [
    { id: 'app1', de: 'Was kann ich für Sie tun?', zh: '我能为您做些什么？', lineId: 'ap1', highlight: 'Was kann ich für Sie tun?' },
    { id: 'app2', de: 'einen Termin verschieben', zh: '改期（推迟/调整预约）', lineId: 'ap2', highlight: 'einen Termin' },
    { id: 'app3', de: 'verlegen', zh: '挪期；调整时间', lineId: 'ap3', highlight: 'verlegen' },
    { id: 'app4', de: 'etwas frei haben', zh: '有空档/有名额', lineId: 'ap4', highlight: 'etwas frei' },
    { id: 'app5', de: 'wäre ein Termin frei', zh: '有一个预约空位', lineId: 'ap5', highlight: 'wäre ein Termin frei' },
    { id: 'app6', de: 'Das passt wunderbar.', zh: '这时间太合适了。', lineId: 'ap6', highlight: 'Das passt wunderbar.' },
    { id: 'app7', de: 'eine Bestätigung', zh: '一份确认函', lineId: 'ap7', highlight: 'eine Bestätigung' },
    { id: 'app8', de: 'per E-Mail', zh: '通过电子邮件', lineId: 'ap7', highlight: 'per E-Mail' },
  ],
}

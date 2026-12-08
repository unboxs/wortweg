import type { Scene } from './types'

export const HOTEL_SCENE: Scene = {
  id: 'hotel',
  title: '酒店入住',
  hook: '你出差到达汉堡，在前台办理入住手续并询问早餐和无线网。',
  tip: '德语酒店常用 Zimmer reservieren（预订房间）、mit Frühstück（含早餐）和 der Schlüssel / die Zimmerkarte（房卡）。',
  recap: '你现在能独立完成酒店入住登记、确认早餐时间以及询问 Wi-Fi 密码。',
  lines: [
    { id: 'ht1', speaker: '前台', de: 'Herzlich willkommen! Haben Sie ein Zimmer reserviert?' },
    { id: 'ht2', speaker: '你', de: 'Ja, auf den Namen Chen für drei Nächte.' },
    { id: 'ht3', speaker: '前台', de: 'Gern, ein Einzelzimmer mit Frühstück. Hier ist Ihre Zimmerkarte.' },
    { id: 'ht4', speaker: '你', de: 'Danke! Wann gibt es morgens Frühstück?' },
    { id: 'ht5', speaker: '前台', de: 'Von sieben bis zehn Uhr im Erdgeschoss.' },
    { id: 'ht6', speaker: '你', de: 'Und wie ist das Passwort für das WLAN?' },
    { id: 'ht7', speaker: '前台', de: 'Das Passwort steht auf der Karte. Einen angenehmen Aufenthalt!' },
  ],
  phrases: [
    { id: 'htp1', de: 'ein Zimmer reserviert', zh: '预订了一间房', lineId: 'ht1', highlight: 'ein Zimmer reserviert' },
    { id: 'htp2', de: 'für drei Nächte', zh: '住三晚', lineId: 'ht2', highlight: 'für drei Nächte' },
    { id: 'htp3', de: 'das Einzelzimmer', zh: '单人间', lineId: 'ht3', highlight: 'Einzelzimmer' },
    { id: 'htp4', de: 'mit Frühstück', zh: '含早餐', lineId: 'ht3', highlight: 'mit Frühstück' },
    { id: 'htp5', de: 'die Zimmerkarte', zh: '房卡', lineId: 'ht3', highlight: 'Zimmerkarte' },
    { id: 'htp6', de: 'im Erdgeschoss', zh: '在一楼（底层）', lineId: 'ht5', highlight: 'im Erdgeschoss' },
    { id: 'htp7', de: 'das Passwort', zh: '密码', lineId: 'ht6', highlight: 'Passwort' },
    { id: 'htp8', de: 'Einen angenehmen Aufenthalt!', zh: '祝您入住愉快！', lineId: 'ht7', highlight: 'Einen angenehmen Aufenthalt!' },
  ],
}

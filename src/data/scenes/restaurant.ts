import type { Scene } from './types'

export const RESTAURANT_SCENE: Scene = {
  id: 'restaurant',
  title: '在餐厅点菜',
  hook: '周末晚上你和朋友去一家德式小馆吃饭。',
  tip: '点单用 Ich nehme … 或 Ich hätte gern …；结账叫服务员常说 Entschuldigung, zahlen bitte!。',
  recap: '你现在可以看菜单点主菜和饮料，并礼貌地请服务员买单。',
  lines: [
    { id: 'rs1', speaker: '服务员', de: 'Guten Abend! Haben Sie schon gewählt?' },
    { id: 'rs2', speaker: '你', de: 'Ja, ich nehme die Gemüsesuppe und einen Salat.' },
    { id: 'rs3', speaker: '服务员', de: 'Und was möchten Sie trinken?' },
    { id: 'rs4', speaker: '你', de: 'Eine Apfelschorle, bitte.' },
    { id: 'rs5', speaker: '服务员', de: 'Gern. Hat es Ihnen geschmeckt?' },
    { id: 'rs6', speaker: '你', de: 'Ja, sehr lecker! Wir möchten bitte zahlen.' },
    { id: 'rs7', speaker: '服务员', de: 'Zusammen oder getrennt?' },
    { id: 'rs8', speaker: '你', de: 'Zusammen, bitte. Stimmt so!' },
  ],
  phrases: [
    { id: 'rsp1', de: 'Haben Sie schon gewählt?', zh: '您选好了吗？', lineId: 'rs1', highlight: 'Haben Sie schon gewählt?' },
    { id: 'rsp2', de: 'ich nehme …', zh: '我要（点）……', lineId: 'rs2', highlight: 'ich nehme' },
    { id: 'rsp3', de: 'die Gemüsesuppe', zh: '蔬菜汤', lineId: 'rs2', highlight: 'die Gemüsesuppe' },
    { id: 'rsp4', de: 'Hat es Ihnen geschmeckt?', zh: '合您的胃口吗？（好吃吗？）', lineId: 'rs5', highlight: 'Hat es Ihnen geschmeckt?' },
    { id: 'rsp5', de: 'sehr lecker', zh: '非常好吃', lineId: 'rs6', highlight: 'sehr lecker' },
    { id: 'rsp6', de: 'zahlen', zh: '付账；买单', lineId: 'rs6', highlight: 'zahlen' },
    { id: 'rsp7', de: 'Zusammen oder getrennt?', zh: '一起付还是分开付？', lineId: 'rs7', highlight: 'Zusammen oder getrennt?' },
    { id: 'rsp8', de: 'Stimmt so!', zh: '不用找零了！', lineId: 'rs8', highlight: 'Stimmt so!' },
  ],
}

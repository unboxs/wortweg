import type { Scene } from './types'

export const SUPERMARKET_SCENE: Scene = {
  id: 'supermarket',
  title: '在超市买东西',
  hook: '你下班后去超市买牛奶、苹果和结账。',
  tip: '在超市向工作人员或收银员提问，同样使用礼貌称呼 Sie。',
  recap: '你现在可以在超市询问商品位置、要小票，并用现金或刷卡结账。',
  lines: [
    { id: 'sm1', speaker: '你', de: 'Entschuldigung, wo finde ich die Milch?' },
    { id: 'sm2', speaker: '店员', de: 'Die Milch ist dort hinten links, neben dem Brot.' },
    { id: 'sm3', speaker: '你', de: 'Danke schön! Und haben Sie frische Äpfel?' },
    { id: 'sm4', speaker: '店员', de: 'Ja, gleich hier vorn rechts.' },
    { id: 'sm5', speaker: '收银员', de: 'Brauchen Sie eine Tüte?' },
    { id: 'sm6', speaker: '你', de: 'Nein, danke. Ich habe eine Tasche.' },
    { id: 'sm7', speaker: '收银员', de: 'Das macht sechs Euro vierzig. Möchten Sie den Kassenzettel?' },
    { id: 'sm8', speaker: '你', de: 'Ja, bitte. Mit Karte, danke!' },
  ],
  phrases: [
    { id: 'smp1', de: 'Wo finde ich …?', zh: '我在哪里能找到……？', lineId: 'sm1', highlight: 'wo finde ich' },
    { id: 'smp2', de: 'die Milch', zh: '牛奶', lineId: 'sm1', highlight: 'die Milch' },
    { id: 'smp3', de: 'dort hinten links', zh: '在那边靠后左边', lineId: 'sm2', highlight: 'dort hinten links' },
    { id: 'smp4', de: 'neben dem Brot', zh: '在面包旁边', lineId: 'sm2', highlight: 'neben dem Brot' },
    { id: 'smp5', de: 'frische Äpfel', zh: '新鲜苹果', lineId: 'sm3', highlight: 'frische Äpfel' },
    { id: 'smp6', de: 'eine Tüte', zh: '一个塑料袋/纸袋', lineId: 'sm5', highlight: 'eine Tüte' },
    { id: 'smp7', de: 'eine Tasche', zh: '一个随身包/购物袋', lineId: 'sm6', highlight: 'eine Tasche' },
    { id: 'smp8', de: 'der Kassenzettel', zh: '购物小票', lineId: 'sm7', highlight: 'Kassenzettel' },
  ],
}

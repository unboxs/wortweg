import type { Scene } from './types'

/** 场景 1：第一次打招呼 —— 锁定文案，勿改德语或释义。 */
export const GREETING_SCENE: Scene = {
  id: 'greeting',
  title: '第一次打招呼',
  hook: '你刚到德国，第一次和同学打招呼。',
  tip: '和同学之间用 du。',
  recap: '你现在可以用德语打招呼、说出自己的名字，并问对方近况。',
  lines: [
    { id: 'g1', speaker: 'Anna', de: 'Guten Tag! Ich heiße Anna. Und du?' },
    { id: 'g2', speaker: 'Ben', de: 'Hallo! Ich heiße Ben. Freut mich.' },
    { id: 'g3', speaker: 'Anna', de: 'Freut mich auch. Wie geht’s?' },
    { id: 'g4', speaker: 'Ben', de: 'Gut, danke. Und dir?' },
    { id: 'g5', speaker: 'Anna', de: 'Auch gut, danke!' },
  ],
  phrases: [
    { id: 'gp1', de: 'Guten Tag', zh: '你好（日安，较正式）', lineId: 'g1', highlight: 'Guten Tag' },
    { id: 'gp2', de: 'Hallo', zh: '你好（较随意）', lineId: 'g2', highlight: 'Hallo' },
    { id: 'gp3', de: 'Ich heiße …', zh: '我叫……', lineId: 'g1', highlight: 'Ich heiße' },
    { id: 'gp4', de: 'Und du?', zh: '你呢？', lineId: 'g1', highlight: 'Und du?' },
    { id: 'gp5', de: 'Freut mich.', zh: '很高兴认识你。', lineId: 'g2', highlight: 'Freut mich.' },
    { id: 'gp6', de: 'Freut mich auch.', zh: '我也很高兴认识你。', lineId: 'g3', highlight: 'Freut mich auch.' },
    { id: 'gp7', de: 'Wie geht’s?', zh: '你好吗？', lineId: 'g3', highlight: 'Wie geht’s?' },
    { id: 'gp8', de: 'Gut, danke.', zh: '很好，谢谢。', lineId: 'g4', highlight: 'Gut, danke.' },
    { id: 'gp9', de: 'Und dir?', zh: '你呢？（问候近况时）', lineId: 'g4', highlight: 'Und dir?' },
    { id: 'gp10', de: 'Auch gut, danke!', zh: '也很好，谢谢！', lineId: 'g5', highlight: 'Auch gut, danke!' },
  ],
}

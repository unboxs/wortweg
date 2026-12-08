/** 生活场景课程数据结构：后续加场景只扩内容，不必改播放器。 */

export interface SceneLine {
  id: string
  speaker: string
  /** 锁定的德语句子，显示与跟读都用这一条。 */
  de: string
}

export interface ScenePhrase {
  id: string
  /** 词条展示用德语（可含省略号 …） */
  de: string
  /** 锁定的中文释义 */
  zh: string
  /** 出自哪一句对话 */
  lineId: string
  /**
   * 在该句里高亮的原文片段。
   * 词条是词典形（如 das Brot）而句中是 ein Brot 时，用这里的片段做 color-only 高亮。
   */
  highlight: string
}

export interface Scene {
  id: string
  title: string
  hook: string
  tip: string
  recap: string
  lines: SceneLine[]
  phrases: ScenePhrase[]
}

export type SceneStep = 'cover' | 'dialogue' | 'listen' | 'phrases' | 'practice' | 'recap'

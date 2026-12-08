/** 学习首页「Anki 卡牌」区块的展示状态。catalog 未就绪时不要闪空状态。 */
export type AnkiStudyView = 'loading' | 'empty' | 'list'

export function ankiStudyView(catalogReady: boolean, deckCount: number): AnkiStudyView {
  if (!catalogReady) return 'loading'
  if (deckCount <= 0) return 'empty'
  return 'list'
}

export const ANKI_STUDY_TITLE = 'Anki 卡牌'
export const ANKI_STUDY_EMPTY =
  '导入 Anki 牌组后，可以在这里用原声卡片学习。'
export const ANKI_STUDY_WITH_DECKS =
  '已导入的 Anki 牌组可以在这里用原声卡片学习。'
export const ANKI_STUDY_LOADING = '正在读取已导入的牌组…'

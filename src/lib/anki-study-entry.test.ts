import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  ANKI_STUDY_EMPTY,
  ANKI_STUDY_LOADING,
  ANKI_STUDY_TITLE,
  ANKI_STUDY_WITH_DECKS,
  ankiStudyView,
} from './anki-study-entry'

const root = join(import.meta.dirname, '../..')
const study = readFileSync(join(root, 'src/pages/Study.tsx'), 'utf8')
const copy = readFileSync(join(root, 'src/lib/anki-study-entry.ts'), 'utf8')

describe('ankiStudyView', () => {
  it('shows loading until the catalog is ready, even with zero decks', () => {
    expect(ankiStudyView(false, 0)).toBe('loading')
    expect(ankiStudyView(false, 3)).toBe('loading')
  })

  it('shows empty only after the catalog is ready and there are no decks', () => {
    expect(ankiStudyView(true, 0)).toBe('empty')
  })

  it('shows the list once decks exist', () => {
    expect(ankiStudyView(true, 1)).toBe('list')
    expect(ankiStudyView(true, 4)).toBe('list')
  })
})

describe('study home Anki 卡牌 entry', () => {
  it('always renders a standalone Anki 卡牌 section with locked empty-state copy and importer', () => {
    expect(copy).toContain("ANKI_STUDY_TITLE = 'Anki 卡牌'")
    expect(copy).toContain(ANKI_STUDY_TITLE)
    expect(copy).toContain(ANKI_STUDY_EMPTY)
    expect(copy).toContain(ANKI_STUDY_WITH_DECKS)
    expect(copy).toContain(ANKI_STUDY_LOADING)
    expect(study).toContain('ANKI_STUDY_TITLE')
    expect(study).toContain('ANKI_STUDY_EMPTY')
    expect(study).toContain('ANKI_STUDY_LOADING')
    expect(study).toContain('<ApkgImporter')
    expect(study).not.toContain('if (!decks.length) return null')
    expect(study).not.toContain('我的牌组')
    expect(study).not.toContain('再练几题')
  })

  it('presents a bookshelf with cover open, delete confirm, and import when decks exist', () => {
    expect(study).toContain('anki-bookshelf')
    expect(study).toContain('anki-book-cover')
    expect(study).toContain('decks.map((deck)')
    expect(study).toContain('onOpen={(deckId) => startImported(deckId)}')
    expect(study).toContain('onClick={() => onOpen(deck.id)}')
    expect(study).toContain('catalogReady={decksReady}')
    expect(study).toContain('删除这套牌组？')
    expect(study).toContain('commitDeckRemoval')
    expect(study).toContain('正在删除…')
    expect(study).toContain('「{pendingDelete?.name}」的词条、音频和图片会从这台浏览器删掉。已经放进 Headlist 的文字会留下，但原声和图片会失效。')
    expect(study.split('<ApkgImporter').length - 1).toBeGreaterThanOrEqual(2)
  })
})

import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PRONOUNS, VERBS } from '../data/verbQuest'
import { loadState, saveState } from '../lib/verbQuest/storage'
import VerbLab from '../components/verbQuest/VerbLab'
import VerbAdventure from '../components/verbQuest/VerbAdventure'
import VerbStudio from '../components/verbQuest/VerbStudio'
import type { VerbQuestState, PronounId } from '../lib/verbQuest/types'

type TabId = 'lab' | 'adventure' | 'studio'

const TABS: { id: TabId; label: string; full: string }[] = [
  { id: 'lab', label: '实验室', full: '图解实验室' },
  { id: 'adventure', label: '闯关', full: '闯关大冒险' },
  { id: 'studio', label: '对话', full: '情景对话工坊' },
]

export default function VerbQuest({ embedded = false }: { embedded?: boolean } = {}) {
  const [state, setState] = useState<VerbQuestState>(() => loadState())
  const [activeTab, setActiveTab] = useState<TabId>('lab')

  const handleChangeState = (s: VerbQuestState) => {
    setState(s)
    saveState(s)
  }

  const handleSelectVerb = (i: number) => {
    handleChangeState({ ...state, selectedVerbIdx: i })
  }

  const handleSelectPronoun = (id: PronounId) => {
    handleChangeState({ ...state, selectedPronounId: id })
  }

  return (
    <div className="vq-shell duo-lesson-shell">
      <header className="vq-hud" style={{ marginBottom: '0.75rem' }}>
        {embedded ? null : (
          <Link to="/study" className="btn btn-ghost h-9">
            ← 返回
          </Link>
        )}
        <h1 style={{ fontSize: '1.1rem', fontWeight: 800, margin: 0 }}>变位大冒险</h1>
        <div className="vq-hud-stats" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', fontWeight: 700 }}>
          <span className="vq-hud-hearts">❤️ {state.hearts}</span>
          <span className="vq-hud-xp">⭐ {state.xp} XP</span>
        </div>
      </header>

      <nav className="vq-tabs" aria-label="变位大冒险模式">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`vq-tab ${activeTab === tab.id ? 'vq-tab--active' : ''}`}
            aria-label={tab.full}
            aria-pressed={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      <main>
        {activeTab === 'lab' && (
          <VerbLab
            verbs={VERBS}
            pronouns={PRONOUNS}
            selectedVerbIdx={state.selectedVerbIdx}
            selectedPronounId={state.selectedPronounId}
            onSelectVerb={handleSelectVerb}
            onSelectPronoun={handleSelectPronoun}
          />
        )}
        {activeTab === 'adventure' && (
          <VerbAdventure state={state} onChangeState={handleChangeState} />
        )}
        {activeTab === 'studio' && (
          <VerbStudio
            onComplete={() =>
              handleChangeState({ ...state, xp: state.xp + 15 })
            }
          />
        )}
      </main>

      <footer className="vq-footer-attr">
        短语/词汇来自 GermanGarden 笔记整理（沪江《走遍德国》），私人学习用
      </footer>
    </div>
  )
}

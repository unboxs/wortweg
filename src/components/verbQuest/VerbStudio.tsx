import { useState } from 'react'
import { SCENARIOS } from '../../data/verbQuest'
import type { Scenario } from '../../lib/verbQuest/types'

interface VerbStudioProps {
  onComplete?: () => void
}

interface ChatEntry {
  npcDe: string
  npcCn: string
  userText: string
  correct: boolean
  explain: string
}

export default function VerbStudio({ onComplete }: VerbStudioProps) {
  const scenarios: Scenario[] = Object.values(SCENARIOS)
  const [selectedScenario, setSelectedScenario] = useState<Scenario | null>(null)
  const [stepIdx, setStepIdx] = useState(0)
  const [selectedText, setSelectedText] = useState<string | null>(null)
  const [chatLog, setChatLog] = useState<ChatEntry[]>([])

  const startScenario = (scenario: Scenario) => {
    setSelectedScenario(scenario)
    setStepIdx(0)
    setSelectedText(null)
    setChatLog([])
  }

  const handleOption = (text: string, correct: boolean, explain: string) => {
    if (selectedText !== null || !selectedScenario) return
    setSelectedText(text)
    const step = selectedScenario.steps[stepIdx]
    setChatLog((prev) => [
      ...prev,
      { npcDe: step.npcDe, npcCn: step.npcCn, userText: text, correct, explain },
    ])
  }

  const retry = () => {
    setSelectedText(null)
    setChatLog((prev) => prev.slice(0, -1))
  }

  const nextStep = () => {
    if (!selectedScenario) return
    if (stepIdx + 1 >= selectedScenario.steps.length) {
      onComplete?.()
      setSelectedScenario(null)
      setStepIdx(0)
      setSelectedText(null)
      setChatLog([])
    } else {
      setStepIdx(stepIdx + 1)
      setSelectedText(null)
    }
  }

  const backToList = () => {
    setSelectedScenario(null)
    setStepIdx(0)
    setSelectedText(null)
    setChatLog([])
  }

  /* ---------- 场景列表 ---------- */
  if (!selectedScenario) {
    return (
      <div className="vq-studio">
        <h3 className="vq-studio__list-title">选择一个情景开始对话</h3>
        <div className="vq-studio__scenario-list">
          {scenarios.map((s) => (
            <button
              key={s.id}
              type="button"
              className="vq-card vq-studio__scenario-card"
              onClick={() => startScenario(s)}
            >
              <span className="vq-studio__avatar" aria-hidden>{s.npcAvatar}</span>
              <span className="vq-studio__scenario-title">{s.title}</span>
              <span className="vq-studio__scenario-desc">{s.desc}</span>
              <span className="vq-studio__scenario-npc">NPC: {s.npcName}</span>
            </button>
          ))}
        </div>
      </div>
    )
  }

  /* ---------- 对话视图 ---------- */
  const step = selectedScenario.steps[stepIdx]
  const lastEntry = chatLog[chatLog.length - 1]
  const isCorrect = lastEntry?.correct ?? false
  const isLastStep = stepIdx + 1 >= selectedScenario.steps.length

  return (
    <div className="vq-studio vq-studio--chat">
      <div className="vq-studio__chat-header">
        <button type="button" className="btn btn-3d vq-studio__back" onClick={backToList}>
          ← 离开
        </button>
        <span className="vq-studio__avatar" aria-hidden>{selectedScenario.npcAvatar}</span>
        <span className="vq-studio__npc-name">{selectedScenario.npcName}</span>
        <span className="vq-studio__step-counter">
          {stepIdx + 1} / {selectedScenario.steps.length}
        </span>
      </div>

      {/* 聊天记录 */}
      {chatLog.length > 0 && (
        <div className="vq-chat">
          {chatLog.map((entry, i) => (
            <div key={i} className="vq-studio__chat-exchange">
              <div className="vq-chat-bubble vq-chat-bubble--them">
                <p className="vq-studio__npc-de" lang="de">{entry.npcDe}</p>
                <p className="vq-studio__npc-cn">{entry.npcCn}</p>
              </div>
              <div className={`vq-chat-bubble vq-chat-bubble--me ${entry.correct ? 'vq-chat-bubble--ok' : 'vq-chat-bubble--no'}`}>
                <p className="vq-studio__user-text">{entry.userText}</p>
                <p className="vq-studio__user-feedback">
                  {entry.correct ? '✅' : '❌'} {entry.explain}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 当前步骤 */}
      <div className="vq-studio__current-step">
        <div className="vq-chat-bubble vq-chat-bubble--them">
          <p className="vq-studio__npc-de" lang="de">{step.npcDe}</p>
          <p className="vq-studio__npc-cn">{step.npcCn}</p>
        </div>
        <p className="vq-studio__prompt">{step.prompt}</p>

        {selectedText === null ? (
          <div className="vq-studio__options">
            {step.options.map((opt) => (
              <button
                key={opt.text}
                type="button"
                className="vq-option"
                onClick={() => handleOption(opt.text, opt.correct, opt.explain)}
              >
                {opt.text}
              </button>
            ))}
          </div>
        ) : (
          <div className={`vq-studio__result ${isCorrect ? 'vq-studio__result--ok' : 'vq-studio__result--no'}`}>
            <p className="vq-studio__result-msg">
              {isCorrect ? '✅ 回答正确！' : '❌ 再想想看'}
            </p>
            <p className="vq-studio__result-explain">{lastEntry?.explain}</p>
            <div className="vq-map__sticky-cta">
              {isCorrect ? (
                <button type="button" className="btn btn-3d btn-duo-green" onClick={nextStep}>
                  {isLastStep ? '完成对话' : '继续 →'}
                </button>
              ) : (
                <button type="button" className="btn btn-3d btn-duo-green" onClick={retry}>
                  重试
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

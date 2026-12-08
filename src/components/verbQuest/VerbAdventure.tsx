import { useState, useCallback } from 'react'
import { coreLevelsAsQuest } from '../../lib/verbQuest/coreLevels'
import { buildGardenLevels } from '../../lib/verbQuest/gardenLevels'
import { saveState } from '../../lib/verbQuest/storage'
import type { VerbQuestState, QuestLevel } from '../../lib/verbQuest/types'

interface VerbAdventureProps {
  state: VerbQuestState
  onChangeState: (s: VerbQuestState) => void
}

export default function VerbAdventure({ state, onChangeState }: VerbAdventureProps) {
  const levels: QuestLevel[] = [...coreLevelsAsQuest(), ...buildGardenLevels(20261208)]

  const [currentLevel, setCurrentLevel] = useState<QuestLevel | null>(null)
  const [questionIdx, setQuestionIdx] = useState(0)
  const [selectedOption, setSelectedOption] = useState<string | null>(null)
  const [levelComplete, setLevelComplete] = useState(false)
  const [failed, setFailed] = useState(false)

  const isUnlocked = useCallback(
    (levelId: number) => state.unlockedLevels.includes(levelId),
    [state.unlockedLevels]
  )

  const startLevel = (level: QuestLevel) => {
    if (!isUnlocked(level.id)) return
    setCurrentLevel(level)
    setQuestionIdx(0)
    setSelectedOption(null)
    setLevelComplete(false)
    setFailed(false)
  }

  const handleAnswer = (option: string) => {
    if (selectedOption !== null || !currentLevel) return
    setSelectedOption(option)

    const question = currentLevel.questions[questionIdx]
    const correct = option === question.answer

    if (correct) {
      const newState = { ...state, xp: state.xp + 10 }
      onChangeState(newState)
      saveState(newState)
    } else {
      const newHearts = state.hearts - 1
      const newState = { ...state, hearts: newHearts }
      onChangeState(newState)
      saveState(newState)
      if (newHearts <= 0) {
        setFailed(true)
      }
    }
  }

  const nextQuestion = () => {
    if (!currentLevel) return
    if (questionIdx + 1 >= currentLevel.questions.length) {
      setLevelComplete(true)
      const id = currentLevel.id
      const newUnlocked = [...state.unlockedLevels]
      let nextId: number | null = null
      if (id < 4) nextId = id + 1
      else if (id === 4) nextId = 101
      else if (id === 101) nextId = 102

      if (nextId !== null && !newUnlocked.includes(nextId)) {
        newUnlocked.push(nextId)
      }

      const badge = `level_${id}`
      const newBadges = state.badges.includes(badge)
        ? state.badges
        : [...state.badges, badge]

      const newState = { ...state, unlockedLevels: newUnlocked, badges: newBadges }
      onChangeState(newState)
      saveState(newState)
    } else {
      setQuestionIdx(questionIdx + 1)
      setSelectedOption(null)
    }
  }

  const backToMap = () => {
    if (state.hearts <= 0) {
      const newState = { ...state, hearts: 5 }
      onChangeState(newState)
      saveState(newState)
    }
    setCurrentLevel(null)
    setSelectedOption(null)
    setLevelComplete(false)
    setFailed(false)
  }

  /* ---------- 地图视图 ---------- */
  if (!currentLevel) {
    return (
      <div className="vq-map">
        <div className="vq-map__stats">
          <span className="vq-map__xp">⭐ {state.xp}</span>
          <span className="vq-map__hearts">❤️ ×{state.hearts}</span>
          <span className="vq-map__badges">🏅 {state.badges.length}</span>
        </div>

        <div className="vq-map__levels">
          {levels.map((level) => {
            const unlocked = isUnlocked(level.id)
            return (
              <button
                key={level.id}
                type="button"
                className={`vq-card vq-map__level ${unlocked ? '' : 'vq-map__level--locked'}`}
                style={{ borderColor: level.color, background: level.bg }}
                onClick={() => startLevel(level)}
                disabled={!unlocked}
              >
                <span className="vq-map__level-id">
                  {unlocked ? `第 ${level.id} 关` : '🔒'}
                </span>
                <span className="vq-map__level-name">{level.name}</span>
                <span className="vq-map__level-tag">{level.tag}</span>
                <span className="vq-map__level-desc">{level.desc}</span>
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  /* ---------- 失败视图 ---------- */
  if (failed) {
    return (
      <div className="vq-map vq-map--fail">
        <div className="vq-card vq-map__fail-card">
          <p className="vq-map__fail-title">💔 生命值耗尽！</p>
          <p className="vq-map__fail-msg">别灰心，再试一次吧！</p>
          <div className="vq-map__sticky-cta">
            <button type="button" className="btn btn-3d btn-duo-green" onClick={backToMap}>
              返回地图
            </button>
          </div>
        </div>
      </div>
    )
  }

  /* ---------- 通关视图 ---------- */
  if (levelComplete) {
    return (
      <div className="vq-map vq-map--complete">
        <div className="vq-card vq-map__complete-card">
          <p className="vq-map__complete-title">🎉 通关成功！</p>
          <p className="vq-map__complete-msg">
            「{currentLevel.name}」已完成，获得 +{currentLevel.questions.length * 10} XP
          </p>
          <div className="vq-map__sticky-cta">
            <button type="button" className="btn btn-3d btn-duo-green" onClick={backToMap}>
              返回地图
            </button>
          </div>
        </div>
      </div>
    )
  }

  /* ---------- 答题视图 ---------- */
  const question = currentLevel.questions[questionIdx]
  const isCorrect = selectedOption !== null && selectedOption === question.answer
  const isLastQuestion = questionIdx + 1 >= currentLevel.questions.length
  const progressPct = ((questionIdx + 1) / currentLevel.questions.length) * 100

  const ctaLabel = isLastQuestion ? '完成' : isCorrect ? '下一题 →' : '继续'

  return (
    <div className="vq-map vq-map--playing">
      <div className="vq-map__header">
        <button type="button" className="btn btn-3d vq-map__back" onClick={backToMap}>
          ← 返回
        </button>
        <span className="vq-map__level-label">{currentLevel.name}</span>
        <span className="vq-map__progress">
          {questionIdx + 1} / {currentLevel.questions.length}
        </span>
        <span className="vq-map__hearts">❤️ ×{state.hearts}</span>
      </div>

      <div className="vq-progress" role="progressbar" aria-valuenow={Math.round(progressPct)} aria-valuemin={0} aria-valuemax={100}>
        <div className="vq-progress-fill" style={{ width: `${progressPct}%` }} />
      </div>

      <div className="vq-card vq-map__question-card">
        <span className="vq-map__question-tag">{question.tag}</span>
        <p className="vq-map__question-prompt">{question.prompt}</p>
        {question.hint && <p className="vq-map__question-hint">💡 {question.hint}</p>}

        <div className="vq-map__options">
          {question.options.map((option) => {
            let cls = 'vq-option'
            if (selectedOption !== null) {
              if (option === question.answer) cls += ' vq-option--correct'
              else if (option === selectedOption) cls += ' vq-option--wrong'
            }
            return (
              <button
                key={option}
                type="button"
                className={cls}
                onClick={() => handleAnswer(option)}
                disabled={selectedOption !== null}
              >
                {option}
              </button>
            )
          })}
        </div>

        {selectedOption !== null && (
          <div className={`vq-map__feedback ${isCorrect ? 'vq-map__feedback--ok' : 'vq-map__feedback--no'}`}>
            <p className="vq-map__feedback-result">
              {isCorrect ? '✅ 正确！' : '❌ 不对哦'}
            </p>
            {question.explain && (
              <p className="vq-map__feedback-explain">{question.explain}</p>
            )}
          </div>
        )}
      </div>

      {selectedOption !== null && (
        <div className="vq-map__sticky-cta">
          <button
            type="button"
            className="btn btn-3d btn-duo-green vq-map__next"
            onClick={nextQuestion}
          >
            {ctaLabel}
          </button>
        </div>
      )}
    </div>
  )
}

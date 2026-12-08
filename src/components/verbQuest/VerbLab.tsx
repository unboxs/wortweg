import { useMemo } from 'react'
import { conjugateForm, explainConjugation } from '../../lib/verbQuest/conjugate'
import type { Verb, Pronoun, PronounId } from '../../lib/verbQuest/types'

interface VerbLabProps {
  verbs: Verb[]
  pronouns: Pronoun[]
  selectedVerbIdx: number
  selectedPronounId: PronounId
  onSelectVerb: (i: number) => void
  onSelectPronoun: (id: PronounId) => void
}

export default function VerbLab({
  verbs,
  pronouns,
  selectedVerbIdx,
  selectedPronounId,
  onSelectVerb,
  onSelectPronoun,
}: VerbLabProps) {
  const verb = verbs[selectedVerbIdx]
  const pronoun = pronouns.find((p) => p.id === selectedPronounId) ?? pronouns[0]

  const explain = useMemo(() => {
    if (!verb || !pronoun) return null
    return explainConjugation(verb, pronoun)
  }, [verb, pronoun])

  const form = useMemo(() => {
    if (!verb || !pronoun) return ''
    return conjugateForm(verb, pronoun.id)
  }, [verb, pronoun])

  if (!verb || !pronoun || !explain) return null

  const example = verb.examples?.[pronoun.id]

  return (
    <div className="vq-lab">
      {/* 动词选择 */}
      <section className="vq-lab__section">
        <h3 className="vq-lab__section-title">选择动词</h3>
        <div className="vq-lab__verb-grid">
          {verbs.map((v, i) => (
            <button
              key={v.infinitive}
              type="button"
              className={`vq-chip vq-lab__verb ${i === selectedVerbIdx ? 'is-selected' : ''}`}
              aria-pressed={i === selectedVerbIdx}
              onClick={() => onSelectVerb(i)}
            >
              <span className="vq-lab__verb-inf">{v.infinitive}</span>
              <span className="vq-lab__verb-meaning">{v.meaning}</span>
            </button>
          ))}
        </div>
      </section>

      {/* 人称选择 */}
      <section className="vq-lab__section">
        <h3 className="vq-lab__section-title">选择人称</h3>
        <div className="vq-lab__pronoun-row">
          {pronouns.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`vq-chip vq-lab__pronoun ${p.id === selectedPronounId ? 'is-selected' : ''}`}
              aria-pressed={p.id === selectedPronounId}
              onClick={() => onSelectPronoun(p.id)}
            >
              <span className="vq-lab__pronoun-label">{p.label.split(/[\s/]+/)[0]}</span>
            </button>
          ))}
        </div>
        <p className="vq-lab__pronoun-sub">{pronoun.sub}</p>
      </section>

      {/* 变位结果 */}
      <section className="vq-lab__result vq-card" style={{ borderColor: explain.borderColor }}>
        <h4 className="vq-lab__result-title">{explain.title}</h4>
        <div className="vq-lab__stem-ending">
          <span className="vq-lab__stem">{explain.stemDisplay}</span>
          <span className="vq-lab__plus">+</span>
          <span className="vq-lab__ending">{explain.endingDisplay}</span>
          <span className="vq-lab__equals">=</span>
          <strong className="vq-lab__form">{form}</strong>
        </div>
        <div
          className="vq-lab__explain"
          dangerouslySetInnerHTML={{ __html: explain.descHtml }}
        />
      </section>

      {/* 例句 */}
      {example && (
        <section className="vq-lab__example vq-card">
          <p className="vq-lab__example-de" lang="de">{example[0]}</p>
          <p className="vq-lab__example-zh">{example[1]}</p>
        </section>
      )}
    </div>
  )
}

import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BookA, Check, Library, PlusCircle, Volume2, X } from 'lucide-react'
import { BANK } from '../data/bank'
import type { BankCategory } from '../types'
import BankCategoryGroups from './BankCategoryGroups'
import { useSpeech } from '../hooks/useSpeech'
import { useStore, type NewEntrySeed } from '../store'
import { transcribed } from '../lib/exercises'
import { gradeCloze, gradeMatch, makeMatchRound, type MatchRound } from '../lib/practice-games'
import {
  bankLearnedKey,
  countLearnedInCategory,
  loadBankLearned,
  markBankLearned,
  type BankLearnedKey,
} from '../lib/bank-learned'
import {
  buildBankRound,
  keysLearnedFromStep,
  type BankRoundPlan,
  type BankRoundStep,
  type BankWordRef,
} from '../lib/bank-vocab-round'
import { primeMobileTtsAudio, unlockMobileSpeech } from '../lib/tts'

type View = 'home' | 'round' | 'learned'

/**
 * 学习模式 · 背单词：分类浏览大词库，每轮 10 词轮转题型，学过可加入 Headlist。
 */
export default function BankVocabPanel() {
  const nav = useNavigate()
  const createList = useStore((s) => s.createList)
  const recordStudy = useStore((s) => s.recordStudy)
  const { speak } = useSpeech()
  const [learned, setLearned] = useState<Set<BankLearnedKey>>(() => loadBankLearned())
  const [view, setView] = useState<View>('home')
  const [selectedCat, setSelectedCat] = useState<BankCategory | null>(null)
  const [plan, setPlan] = useState<BankRoundPlan | null>(null)
  const [stepIdx, setStepIdx] = useState(0)
  const [roundCorrect, setRoundCorrect] = useState(0)
  const [roundNewLearned, setRoundNewLearned] = useState<BankLearnedKey[]>([])
  const [finished, setFinished] = useState(false)
  const [pickedLearned, setPickedLearned] = useState<Set<BankLearnedKey>>(() => new Set())

  const refreshLearned = () => setLearned(loadBankLearned())

  const startRound = (cat: BankCategory) => {
    const next = buildBankRound(cat, loadBankLearned())
    if (!next) return
    setSelectedCat(cat)
    setPlan(next)
    setStepIdx(0)
    setRoundCorrect(0)
    setRoundNewLearned([])
    setFinished(false)
    setView('round')
  }

  const onStepCorrect = (step: BankRoundStep) => {
    recordStudy(1)
    setRoundCorrect((n) => n + 1)
    const keys = keysLearnedFromStep(step, true)
    const before = loadBankLearned()
    const fresh = keys.filter((k) => !before.has(k))
    if (keys.length) {
      const next = markBankLearned(keys)
      setLearned(next)
      if (fresh.length) setRoundNewLearned((prev) => [...new Set([...prev, ...fresh])])
    }
  }

  const advance = () => {
    if (!plan) return
    if (stepIdx + 1 >= plan.steps.length) {
      setFinished(true)
      refreshLearned()
      return
    }
    setStepIdx((i) => i + 1)
  }

  const learnedEntries = useMemo(() => {
    const out: BankWordRef[] = []
    for (const cat of BANK) {
      for (const e of cat.entries) {
        const key = bankLearnedKey(cat.id, e.german)
        if (learned.has(key)) {
          out.push({
            key,
            categoryId: cat.id,
            german: e.german,
            zh: e.zh,
            example: e.example,
          })
        }
      }
    }
    return out
  }, [learned])

  const addPickedToHeadlist = () => {
    const seeds: NewEntrySeed[] = learnedEntries
      .filter((w) => pickedLearned.has(w.key))
      .map((w) => ({
        german: w.german,
        zh: w.zh,
        example: w.example,
        tags: [w.categoryId, 'bank-learned'],
      }))
    if (!seeds.length) return
    const id = createList(`Headlist · 已学词库 · ${new Date().toLocaleDateString('zh-CN')}`, seeds)
    setPickedLearned(new Set())
    nav(`/write/${id}`)
  }

  const addRoundLearnedToHeadlist = () => {
    if (!plan || roundNewLearned.length === 0) return
    const byKey = new Map(plan.words.map((w) => [w.key, w]))
    const seeds: NewEntrySeed[] = roundNewLearned
      .map((k) => byKey.get(k))
      .filter((w): w is BankWordRef => Boolean(w))
      .map((w) => ({
        german: w.german,
        zh: w.zh,
        example: w.example,
        tags: [w.categoryId, 'bank-learned'],
      }))
    if (!seeds.length) return
    const id = createList(`Headlist · ${plan.categoryName}`, seeds, plan.categoryId)
    nav(`/write/${id}`)
  }

  const play = (text: string, rate?: number) => {
    unlockMobileSpeech()
    primeMobileTtsAudio()
    void speak(text, rate)
  }

  if (view === 'learned') {
    return (
      <div className="mx-auto w-full max-w-lg space-y-4 px-4 pb-8">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold tracking-tight">已学过的单词</h2>
          <button type="button" className="btn btn-ghost h-9" onClick={() => setView('home')}>
            返回
          </button>
        </div>
        <p className="text-sm text-zinc-500">勾选后可建成 Headlist 开始抄写冷却。</p>
        {learnedEntries.length === 0 ? (
          <div className="card p-5 text-center text-sm text-zinc-500">还没有学过的词。先挑一个分类练一轮吧。</div>
        ) : (
          <>
            <div className="flex gap-2">
              <button
                type="button"
                className="btn btn-ghost flex-1"
                onClick={() => setPickedLearned(new Set(learnedEntries.map((w) => w.key)))}
              >
                全选
              </button>
              <button type="button" className="btn btn-ghost flex-1" onClick={() => setPickedLearned(new Set())}>
                清空
              </button>
            </div>
            <ul className="space-y-2">
              {learnedEntries.map((w) => {
                const on = pickedLearned.has(w.key)
                return (
                  <li key={w.key}>
                    <button
                      type="button"
                      className={`card flex w-full items-center gap-3 p-3 text-left ${on ? 'border-[#58cc02]/60 bg-duo-soft' : ''}`}
                      onClick={() => {
                        setPickedLearned((prev) => {
                          const next = new Set(prev)
                          if (next.has(w.key)) next.delete(w.key)
                          else next.add(w.key)
                          return next
                        })
                      }}
                    >
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${
                          on ? 'border-[#58cc02] bg-[#58cc02] text-white' : 'border-zinc-300'
                        }`}
                        aria-hidden
                      >
                        {on ? <Check size={14} /> : null}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold" lang="de">
                          {w.german}
                        </span>
                        <span className="block text-sm text-zinc-500">{w.zh}</span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
            <button
              type="button"
              className="btn btn-gold w-full min-h-12"
              disabled={pickedLearned.size === 0}
              onClick={addPickedToHeadlist}
            >
              <PlusCircle size={16} /> 将已选 {pickedLearned.size} 词加入 Headlist
            </button>
          </>
        )}
      </div>
    )
  }

  if (view === 'round' && plan) {
    if (finished) {
      return (
        <div className="mx-auto flex w-full max-w-lg flex-col items-center px-4 pb-10 pt-6 text-center">
          <div className="card w-full p-6">
            <Library className="mx-auto mb-3 text-duo" size={28} />
            <h2 className="text-xl font-extrabold">本轮练完了</h2>
            <p className="mt-2 text-sm text-zinc-500">
              做对 {roundCorrect} 题 · 新学过 {roundNewLearned.length} 个词
              {plan.reviewMode ? '（本轮含复习）' : ''}
            </p>
            <div className="mt-6 space-y-2">
              {selectedCat ? (
                <button type="button" className="btn btn-gold w-full min-h-12" onClick={() => startRound(selectedCat)}>
                  再来 10 个
                </button>
              ) : null}
              {roundNewLearned.length > 0 ? (
                <button type="button" className="btn btn-ghost w-full min-h-12" onClick={addRoundLearnedToHeadlist}>
                  <PlusCircle size={16} /> 将本轮学过的加入 Headlist
                </button>
              ) : null}
              <button
                type="button"
                className="btn btn-ghost w-full min-h-12"
                onClick={() => {
                  setView('learned')
                  refreshLearned()
                }}
              >
                查看已学
              </button>
              <button
                type="button"
                className="btn btn-ghost w-full"
                onClick={() => {
                  setView('home')
                  setPlan(null)
                }}
              >
                换分类
              </button>
            </div>
          </div>
        </div>
      )
    }

    const step = plan.steps[stepIdx]
    return (
      <div className="mx-auto w-full max-w-lg px-4 pb-8">
        <div className="mb-3 flex items-center justify-between gap-2">
          <button
            type="button"
            className="btn btn-ghost h-9"
            onClick={() => {
              setView('home')
              setPlan(null)
            }}
          >
            <X size={15} /> 退出本轮
          </button>
          <span className="text-sm font-semibold text-zinc-500">
            {stepIdx + 1} / {plan.steps.length} · {plan.categoryName}
          </span>
        </div>
        <BankRoundStepView
          step={step}
          play={play}
          onCorrect={() => {
            onStepCorrect(step)
            window.setTimeout(advance, 650)
          }}
          onWrongContinue={advance}
          onMatchComplete={(ok) => {
            if (ok) onStepCorrect(step)
            advance()
          }}
        />
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-lg space-y-4 px-4 pb-8">
      <div className="card space-y-3 p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-duo-soft text-duo">
            <BookA size={22} aria-hidden />
          </div>
          <div>
            <h2 className="text-lg font-extrabold tracking-tight">背单词</h2>
            <p className="mt-1 text-sm leading-relaxed text-zinc-500">
              从大词库挑分类，每次 10 个词，翻译、连线、补词、默写轮着练。做对就标成学过，也能挑进 Headlist。
            </p>
          </div>
        </div>
        <button type="button" className="btn btn-ghost w-full min-h-11" onClick={() => setView('learned')}>
          已学过 {learned.size} 词 · 管理 / 加入 Headlist
        </button>
      </div>

      <BankCategoryGroups
        categories={BANK}
        selectedId={selectedCat?.id}
        layout="stack"
        chipClassName={({ selected, disabled }) => {
          if (disabled)
            return 'flex w-full cursor-not-allowed items-center justify-between rounded-2xl border border-zinc-200 px-4 py-3 text-left text-sm text-zinc-300 dark:border-white/10'
          if (selected)
            return 'flex w-full items-center justify-between rounded-2xl border border-[#58cc02]/60 bg-duo-soft px-4 py-3 text-left text-sm font-semibold text-duo'
          return 'flex w-full items-center justify-between rounded-2xl border border-zinc-200 px-4 py-3 text-left text-sm font-medium text-zinc-700 transition hover:border-[#58cc02]/60 hover:text-duo dark:border-white/10 dark:text-zinc-200'
        }}
        onSelect={(cat) => {
          setSelectedCat(cat)
          startRound(cat)
        }}
        countFor={(cat) => {
          const learnedN = countLearnedInCategory(cat.id, cat.entries, learned)
          const total = cat.entries.length
          return {
            label: `${learnedN}/${total} 学过`,
            disabled: total === 0,
          }
        }}
      />
    </div>
  )
}

function BankRoundStepView({
  step,
  play,
  onCorrect,
  onWrongContinue,
  onMatchComplete,
}: {
  step: BankRoundStep
  play: (text: string, rate?: number) => void
  onCorrect: () => void
  onWrongContinue: () => void
  onMatchComplete: (ok: boolean) => void
}) {
  const [status, setStatus] = useState<'idle' | 'correct' | 'wrong'>('idle')
  const [typed, setTyped] = useState('')
  const [chosen, setChosen] = useState<string | null>(null)
  const [shake, setShake] = useState(false)

  const stepKey =
    step.kind === 'match' ? `match:${step.pairs.map((p) => p.id).join('|')}` : `${step.kind}:${step.word.key}`

  useEffect(() => {
    setStatus('idle')
    setTyped('')
    setChosen(null)
    setShake(false)
  }, [stepKey])

  if (step.kind === 'match') {
    return <InlineMatchStep pairs={step.pairs} onDone={() => onMatchComplete(true)} />
  }

  const markWrong = () => {
    setStatus('wrong')
    setShake(true)
    window.setTimeout(() => setShake(false), 420)
    if (step.kind === 'dictation') play(step.speakText, 1.35)
    else play(step.word.german, 1.35)
  }

  const title =
    step.kind === 'translate-mc'
      ? '翻译 · 选中文'
      : step.kind === 'translate-write'
        ? '翻译 · 写出德语'
        : step.kind === 'cloze'
          ? '补词'
          : '默写'

  return (
    <div className="card flex flex-col p-5">
      <p className="text-xs font-bold uppercase tracking-wide text-duo">{title}</p>

      {step.kind === 'translate-mc' && (
        <>
          <p className="mt-3 text-2xl font-extrabold" lang="de">
            {step.promptDe}
          </p>
          <button type="button" className="btn btn-gold mt-4 min-h-12 w-full" onClick={() => play(step.promptDe)}>
            <Volume2 size={16} /> 听单词
          </button>
          <div className={`mt-4 grid gap-2 ${shake ? 'course-answer-shake' : ''}`}>
            {step.optionsZh.map((zh) => {
              let cls = 'card w-full p-4 text-left text-base transition hover:border-[#58cc02]/60 disabled:opacity-60'
              if (status === 'correct' && zh === step.answerZh) cls += ' course-answer-correct'
              if (status === 'wrong' && chosen === zh) cls += ' course-answer-wrong'
              if (status === 'wrong' && zh === step.answerZh) cls += ' course-answer-correct'
              return (
                <button
                  key={zh}
                  type="button"
                  disabled={status !== 'idle'}
                  className={cls}
                  onClick={() => {
                    setChosen(zh)
                    if (zh === step.answerZh) {
                      setStatus('correct')
                      onCorrect()
                    } else markWrong()
                  }}
                >
                  {zh}
                </button>
              )
            })}
          </div>
        </>
      )}

      {step.kind === 'translate-write' && (
        <>
          <p className="mt-3 text-lg text-zinc-700 dark:text-zinc-200">{step.promptZh}</p>
          <input
            className={`mt-4 w-full rounded-xl border border-zinc-200 bg-white px-3 py-3 text-lg outline-none focus:border-[#58cc02] dark:border-white/10 dark:bg-zinc-900 ${
              status === 'correct' ? 'course-answer-correct' : status === 'wrong' ? 'course-answer-wrong' : ''
            } ${shake ? 'course-answer-shake' : ''}`}
            lang="de"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            value={typed}
            disabled={status !== 'idle'}
            onChange={(e) => setTyped(e.target.value)}
            placeholder="写出德语…"
          />
          {status === 'idle' && (
            <button
              type="button"
              className="btn btn-gold mt-3 min-h-12 w-full"
              onClick={() => {
                if (transcribed(typed, step.answerDe)) {
                  setStatus('correct')
                  onCorrect()
                } else markWrong()
              }}
            >
              提交
            </button>
          )}
        </>
      )}

      {step.kind === 'cloze' && (
        <>
          <p className="mt-3 text-lg font-medium" lang="de">
            {step.display}
          </p>
          <p className="mt-2 text-sm text-zinc-500">提示：{step.hint}</p>
          <input
            className={`mt-4 w-full rounded-xl border border-zinc-200 bg-white px-3 py-3 text-lg outline-none focus:border-[#58cc02] dark:border-white/10 dark:bg-zinc-900 ${
              status === 'correct' ? 'course-answer-correct' : status === 'wrong' ? 'course-answer-wrong' : ''
            } ${shake ? 'course-answer-shake' : ''}`}
            lang="de"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            value={typed}
            disabled={status !== 'idle'}
            onChange={(e) => setTyped(e.target.value)}
            placeholder="填入空缺…"
          />
          {status === 'idle' && (
            <button
              type="button"
              className="btn btn-gold mt-3 min-h-12 w-full"
              onClick={() => {
                if (gradeCloze(typed, step.answer) || transcribed(typed, step.answer)) {
                  setStatus('correct')
                  onCorrect()
                } else markWrong()
              }}
            >
              提交
            </button>
          )}
        </>
      )}

      {step.kind === 'dictation' && (
        <>
          <p className="mt-3 text-base text-zinc-600 dark:text-zinc-300">听发音或看释义，默写德语</p>
          <p className="mt-2 text-lg">{step.promptZh}</p>
          <button type="button" className="btn btn-gold mt-4 min-h-12 w-full" onClick={() => play(step.speakText)}>
            <Volume2 size={16} /> 听单词
          </button>
          <input
            className={`mt-4 w-full rounded-xl border border-zinc-200 bg-white px-3 py-3 text-lg outline-none focus:border-[#58cc02] dark:border-white/10 dark:bg-zinc-900 ${
              status === 'correct' ? 'course-answer-correct' : status === 'wrong' ? 'course-answer-wrong' : ''
            } ${shake ? 'course-answer-shake' : ''}`}
            lang="de"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            value={typed}
            disabled={status !== 'idle'}
            onChange={(e) => setTyped(e.target.value)}
            placeholder="默写德语…"
          />
          {status === 'idle' && (
            <button
              type="button"
              className="btn btn-gold mt-3 min-h-12 w-full"
              onClick={() => {
                if (transcribed(typed, step.answerDe)) {
                  setStatus('correct')
                  onCorrect()
                } else markWrong()
              }}
            >
              提交
            </button>
          )}
        </>
      )}

      {status === 'wrong' && (
        <div className="mt-4 space-y-3">
          <p className="font-medium text-red-500 dark:text-red-300">
            正确答案：
            <span lang="de">
              {step.kind === 'translate-mc' ? step.answerZh : step.kind === 'cloze' ? step.answer : step.answerDe}
            </span>
          </p>
          <button type="button" className="btn btn-gold min-h-12 w-full" onClick={onWrongContinue}>
            继续
          </button>
        </div>
      )}
      {status === 'correct' && <p className="mt-4 font-semibold text-[#58cc02]">太棒了！</p>}
    </div>
  )
}

function InlineMatchStep({
  pairs,
  onDone,
}: {
  pairs: { id: string; german: string; zh: string }[]
  onDone: () => void
}) {
  const [batch, setBatch] = useState<MatchRound | null>(null)
  const [locked, setLocked] = useState<Set<string>>(() => new Set())
  const [selWord, setSelWord] = useState<string | null>(null)
  const [wrongZh, setWrongZh] = useState<string | null>(null)

  const pairsKey = pairs.map((p) => p.id).join('|')
  useEffect(() => {
    setBatch(makeMatchRound(pairs, []))
    setLocked(new Set())
    setSelWord(null)
    setWrongZh(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pairsKey])

  if (!batch) {
    return <p className="text-sm text-zinc-500">准备连线…</p>
  }

  const cellCls = (state: 'idle' | 'sel' | 'locked' | 'wrong') =>
    `card block w-full cursor-pointer p-3 text-center text-sm transition ${
      state === 'sel'
        ? 'border-[#58cc02]/70 bg-duo-soft text-duo'
        : state === 'locked'
          ? 'border-emerald-400/50 bg-emerald-400/10 text-emerald-600 opacity-60'
          : state === 'wrong'
            ? 'border-red-400 bg-red-50 text-red-500'
            : 'hover:border-zinc-300'
    }`

  return (
    <div className="card p-4">
      <p className="mb-1 text-xs font-bold uppercase tracking-wide text-duo">连线</p>
      <p className="mb-4 text-sm text-zinc-500">
        先点德语，再点中文 · {locked.size}/{batch.pairs.length}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-2">
          {batch.left.map((p) => (
            <button
              key={p.id}
              type="button"
              className={cellCls(locked.has(p.german) ? 'locked' : selWord === p.german ? 'sel' : 'idle')}
              onClick={() => {
                if (locked.has(p.german)) return
                setSelWord(p.german === selWord ? null : p.german)
                setWrongZh(null)
              }}
            >
              {p.german}
            </button>
          ))}
        </div>
        <div className="space-y-2">
          {batch.right.map((zh) => {
            const pairZh = batch.pairs.find((p) => p.zh === zh)
            const isLocked = pairZh ? locked.has(pairZh.german) : false
            return (
              <button
                key={zh}
                type="button"
                className={cellCls(isLocked ? 'locked' : wrongZh === zh ? 'wrong' : 'idle')}
                onClick={() => {
                  if (!selWord || isLocked) return
                  const result = gradeMatch(selWord, zh, batch.pairs)
                  if (result === 'correct') {
                    const word = selWord
                    const willComplete = locked.size + 1 === batch.pairs.length
                    setLocked((prev) => new Set(prev).add(word))
                    setSelWord(null)
                    if (willComplete) window.setTimeout(onDone, 450)
                  } else {
                    setWrongZh(zh)
                    window.setTimeout(() => setWrongZh(null), 550)
                    setSelWord(null)
                  }
                }}
              >
                {zh}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

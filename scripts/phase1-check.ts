// 第一周体验：冷却锁、题型、答错说明、音标缺口、主题名。
// 用 Vite 加载源码，这样不用改现有的无扩展名 import。
import assert from 'node:assert/strict'
import { createServer, type ViteDevServer } from 'vite'

const mem = new Map<string, string>()
const storage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => {
    mem.set(k, v)
  },
  removeItem: (k: string) => {
    mem.delete(k)
  },
  clear: () => mem.clear(),
  key: (i: number) => [...mem.keys()][i] ?? null,
  get length() {
    return mem.size
  },
}
Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true })

const server: ViteDevServer = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
})

const gold = await server.ssrLoadModule('/src/lib/goldlist.ts')
const exercises = await server.ssrLoadModule('/src/lib/exercises.ts')
const ipa = await server.ssrLoadModule('/src/lib/ipa.ts')
const labels = await server.ssrLoadModule('/src/lib/labels.ts')
const shadow = await server.ssrLoadModule('/src/lib/shadow.ts')
const shadowSession = await server.ssrLoadModule('/src/lib/shadow-session.ts')
const copyPlayback = await server.ssrLoadModule('/src/lib/copy-playback.ts')
const deckSpeech = await server.ssrLoadModule('/src/lib/deck-speech.ts')
const deckOrder = await server.ssrLoadModule('/src/lib/apkg/order.ts')
const storeMod = await server.ssrLoadModule('/src/store.ts')

const DAY = gold.DAY as number
let failed = 0

function check(name: string, fn: () => void) {
  try {
    fn()
    console.log(`ok  ${name}`)
  } catch (err) {
    failed++
    console.error(`FAIL  ${name}`)
    console.error(err)
  }
}

async function checkAsync(name: string, fn: () => Promise<void>) {
  try {
    await fn()
    console.log(`ok  ${name}`)
  } catch (err) {
    failed++
    console.error(`FAIL  ${name}`)
    console.error(err)
  }
}

const entry = (german: string, id = 'e1') => ({
  id,
  german,
  zh: '释义',
  tags: ['jcpruefung'],
  mastered: false,
  createdAt: 0,
})

const list = (over: Record<string, unknown> = {}) => ({
  id: 'list-1',
  name: 'Headlist · 教材·考试用语',
  round: 0,
  createdAt: 0,
  lastActivityAt: 0,
  entries: [entry('der Test')],
  ...over,
})

const now = Date.UTC(2026, 10, 27)

check('冷却中不能蒸馏，满 14 天可以', () => {
  const cooling = list({ lastActivityAt: now - 10 * DAY })
  assert.equal(gold.stageOf(cooling, 14, now), 'cooling')
  assert.equal(gold.canDistill(cooling, 14, now), false)
  const ready = list({ lastActivityAt: now - 14 * DAY })
  assert.equal(gold.canDistill(ready, 14, now), true)
})

check('未抄写的新列表不能蒸馏，旧列表不带 writePending 时时钟不变', () => {
  const writing = list({ writePending: true, lastActivityAt: now - 30 * DAY })
  assert.equal(gold.stageOf(writing, 14, now), 'writing')
  assert.equal(gold.canDistill(writing, 14, now), false)
  const legacy = list({ lastActivityAt: now - 10 * DAY })
  assert.equal(gold.stageOf(legacy, 14, now), 'cooling')
  assert.equal(legacy.lastActivityAt, now - 10 * DAY)
})

check('冷却天数夹在 5–30', () => {
  assert.equal(gold.clampCooldown(0), 5)
  assert.equal(gold.clampCooldown(14), 14)
  assert.equal(gold.clampCooldown(100), 30)
  assert.equal(gold.clampCooldown(Number.NaN), 14)
  const recent = list({ lastActivityAt: now - 3 * DAY })
  assert.equal(gold.canDistill(recent, 0, now), false)
  const twenty = list({ lastActivityAt: now - 20 * DAY })
  assert.equal(gold.canDistill(twenty, 100, now), false)
  const thirtyOne = list({ lastActivityAt: now - 31 * DAY })
  assert.equal(gold.canDistill(thirtyOne, 100, now), true)
})

check('没有可蒸馏列表时，学习模式计入今日目标', () => {
  const cooling = [list({ lastActivityAt: now - 1 * DAY })]
  const daily = { day: gold.dayKey(new Date(now)), count: 0, practice: 6 }
  const waiting = gold.goalProgress(cooling, 14, daily, now)
  assert.equal(waiting.mode, 'practice')
  assert.equal(waiting.shown, 6)
  const ready = [list({ lastActivityAt: now - 20 * DAY })]
  const distilling = gold.goalProgress(ready, 14, { ...daily, count: 2, practice: 6 }, now)
  assert.equal(distilling.mode, 'distill')
  assert.equal(distilling.shown, 2)
})

check('惯用语不出冠词题，名词会出', () => {
  const idiom = { german: 'das Wort ergreifen', zh: '起立发言' }
  const nerves = { german: 'die Nerven verlieren', zh: '失去冷静' }
  const noun = { german: 'der Test', zh: '测试' }
  assert.equal(exercises.eligibleKinds(idiom).includes('article'), false)
  assert.equal(exercises.eligibleKinds(nerves).includes('article'), false)
  assert.equal(exercises.nounPhrase('das Wort ergreifen'), null)
  assert.equal(exercises.nounPhrase('die Nerven verlieren'), null)
  assert.equal(exercises.eligibleKinds(noun).includes('article'), true)
  assert.equal(exercises.nounPhrase('der Test')?.gender, 'm')
})

check('答错会说明性别', () => {
  const entry = { german: 'der Test', zh: '测试' }
  const article = { kind: 'article' as const, family: '定冠词', answer: 'der', speakOnEnter: false }
  const articleMsg = exercises.explainWrong(entry, article, 'die')
  assert.match(articleMsg, /^不对/)
  assert.match(articleMsg, /阳性/)
  assert.match(articleMsg, /不是「die」/)
  const recall = { kind: 'recall' as const, answer: 'der Test', speakOnEnter: false }
  const recallMsg = exercises.explainWrong(entry, recall, 'die Test')
  assert.match(recallMsg, /^不对/)
  assert.match(recallMsg, /阳性/)
  assert.match(recallMsg, /der/)
  const letters = { kind: 'letters' as const, answer: 'ort', speakOnEnter: false }
  assert.match(exercises.explainWrong({ german: 'der Antwortbogen', zh: '答题纸' }, letters, 'xxx'), /^不对/)
})

check('音标：有出处的补上，没有出处的留空', () => {
  assert.equal(ipa.ipaFor('der Antwortbogen'), undefined)
  const toilette = ipa.ipaFor('die Toilette') as string
  assert.match(toilette, /toˈlɛtə/)
  assert.ok(toilette.replace(/[/\s]/g, '').length > 0)
  const pair = ipa.ipaFor('Arbeitstag/Werktag') as string
  assert.match(pair, /aʁbaɪ̯t͡s/)
  assert.match(pair, /vɛʁk/)
})

check('主题 id 显示中文名', () => {
  assert.equal(labels.tagLabel('jcpruefung'), '教材·考试用语')
  assert.equal(labels.tagLabel('自定义'), '自定义')
})

check('抄写比对区分大小写，变音和空格仍然宽松', () => {
  assert.equal(exercises.transcribed('Haus', 'Haus'), true)
  assert.equal(exercises.transcribed(' Haus ', 'Haus'), true)
  assert.equal(exercises.transcribed('haus', 'Haus'), false)
  assert.equal(exercises.transcribed('der test', 'der Test'), false)
  assert.equal(exercises.transcribed('der  Test', 'der Test'), true)
  assert.equal(exercises.transcribed('Kaese', 'Käse'), true)
  assert.equal(exercises.transcribed('kaese', 'Käse'), false)
  assert.equal(exercises.transcribed('Strasse', 'Straße'), true)
  assert.equal(exercises.transcribed('strasse', 'Straße'), false)
  assert.equal(exercises.transcribed('sich(Dat)', 'sich Dat'), true)
})

check('跟读宽松比对', () => {
  assert.equal(shadow.shadowMatch('der Punkt', 'Punkt'), true)
  assert.equal(shadow.shadowMatch('der Punkt', 'Banane'), false)
  assert.equal(shadow.shadowMatch('Zug', 'zug'), true)
  assert.equal(shadow.shadowMatch('Zug', 'ZUG'), true)
  assert.equal(shadow.shadowMatch('Zug', 'Bahn'), false)
  assert.equal(exercises.transcribed('haus', 'Haus'), false)
  assert.equal(exercises.transcribed('Haus', 'Haus'), true)
})

check('跟读弹层把识别当成不准确的参考，语言仍是 de-DE', () => {
  assert.equal(shadowSession.SHADOW_RECOG_LANG, 'de-DE')
  const recog = { lang: 'en-US', interimResults: true, continuous: true, maxAlternatives: 3 }
  shadowSession.applyRecognitionConfig(recog)
  assert.equal(recog.lang, 'de-DE')
  assert.equal(shadowSession.initialShadowPhase(true, false), 'ready')
  assert.equal(shadowSession.shadowPanel('ready').listening, false)
  assert.equal(shadowSession.shadowPanel('match', { heard: 'Zug' }).heardLine, '系统听成了：Zug')
  assert.equal(shadowSession.shadowPanel('mismatch', { heard: 'Banane' }).heardLine, '系统听成了：Banane')
  assert.equal(shadowSession.phaseAfterTranscript('der Punkt', 'Punkt'), 'match')
  assert.equal(shadowSession.phaseAfterTranscript('Zug', 'zug'), 'match')
  assert.equal(shadowSession.phaseAfterTranscript('Zug', 'ZUG'), 'match')
  assert.equal(shadowSession.formatHeard('zug'), '系统听成了：zug')
  assert.equal(shadowSession.formatHeard('ZUG'), '系统听成了：ZUG')
  assert.equal(shadowSession.shadowPanel('denied').primary, 'retry')
  shadowSession.setShadowDialogOpen(false)
})

check('直接蒸馏冷却中的列表不会记成长期记忆', () => {
  const { useStore } = storeMod
  const id = useStore.getState().createList('考试', [{ german: 'der Test', zh: '测试', tags: ['jcpruefung'] }])
  const created = useStore.getState().lists.find((l: { id: string }) => l.id === id)
  assert.equal(created.writePending, true)
  assert.equal(useStore.getState().distillList(id, [created.entries[0].id]), null)
  assert.equal(useStore.getState().lists.find((l: { id: string }) => l.id === id).entries[0].mastered, false)
  assert.equal(useStore.getState().finishWriting(id), false)

  useStore.getState().markCopied(id, created.entries[0].id)
  assert.equal(useStore.getState().finishWriting(id), true)
  const cooling = useStore.getState().lists.find((l: { id: string }) => l.id === id)
  assert.equal(cooling.writePending, false)
  assert.equal(gold.canDistill(cooling, 14), false)
  assert.equal(useStore.getState().distillList(id, [cooling.entries[0].id]), null)
  assert.equal(useStore.getState().lists.find((l: { id: string }) => l.id === id).entries[0].mastered, false)

  useStore.setState({
    lists: useStore.getState().lists.map((l: { id: string; lastActivityAt: number }) =>
      l.id === id ? { ...l, lastActivityAt: Date.now() - 20 * DAY } : l,
    ),
  })
  const opened = useStore.getState().lists.find((l: { id: string }) => l.id === id)
  assert.equal(gold.canDistill(opened, 14), true)
  const result = useStore.getState().distillList(id, [])
  assert.ok(result)
  assert.equal(result.mastered, 0)
  assert.equal(useStore.getState().lists.find((l: { id: string }) => l.id === id).entries[0].mastered, false)
})

check('抄写页出现时只安排一遍常速', () => {
  assert.deepEqual(copyPlayback.copyAutoCue(true, ' der Test ', 1), { text: 'der Test', rate: 1 })
  assert.equal(copyPlayback.copyAutoCue(false, 'der Test', 1), null)
  assert.equal(copyPlayback.copyAutoCue(true, '   ', 1), null)
})

check('抄写自动朗读带着牌组原声，关掉自动朗读则不播', () => {
  assert.deepEqual(
    copyPlayback.copyAutoCue(true, ' das Haus ', 1, { sourceDeckId: 'deck-1', audioName: 'haus.mp3' }),
    { text: 'das Haus', rate: 1, sourceDeckId: 'deck-1', audioName: 'haus.mp3' },
  )
  assert.equal(
    copyPlayback.copyAutoCue(false, 'das Haus', 1, { sourceDeckId: 'deck-1', audioName: 'haus.mp3' }),
    null,
  )
  assert.deepEqual(copyPlayback.copyAutoCue(true, 'das Haus', 0.6, { sourceDeckId: 'deck-1' }), {
    text: 'das Haus',
    rate: 0.6,
  })
})

await checkAsync('抄对后只读一遍慢速，播完才算结束', async () => {
  const calls: { text: string; rate: number }[] = []
  let settled = false
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  const pending = copyPlayback
    .afterCorrectCopy({
      autoSpeak: true,
      text: 'der Test',
      slowRate: 0.6,
      play: async (cue: { text: string; rate: number }) => {
        calls.push({ text: cue.text, rate: cue.rate })
        await gate
      },
    })
    .then(() => {
      settled = true
    })
  await Promise.resolve()
  assert.equal(settled, false)
  assert.deepEqual(calls, [{ text: 'der Test', rate: 0.6 }])
  release()
  await pending
  assert.equal(settled, true)
  assert.equal(calls.length, 1)
})

await checkAsync('抄对后的慢速也带着牌组原声', async () => {
  const calls: { text: string; rate: number; sourceDeckId?: string; audioName?: string }[] = []
  await copyPlayback.afterCorrectCopy({
    autoSpeak: true,
    text: 'Haus',
    slowRate: 0.6,
    sourceDeckId: 'deck-1',
    audioName: 'haus.mp3',
    play: async (cue: { text: string; rate: number; sourceDeckId?: string; audioName?: string }) => {
      calls.push(cue)
    },
  })
  assert.deepEqual(calls, [{ text: 'Haus', rate: 0.6, sourceDeckId: 'deck-1', audioName: 'haus.mp3' }])
})

await checkAsync('教学自动朗读有原声时用牌组文件的常速和慢速', async () => {
  const plan = deckSpeech.speechPlan(
    { german: ' das Haus ', sourceDeckId: 'deck-1', audioName: ' haus.mp3 ' },
    1,
    0.6,
  )
  assert.deepEqual(plan, {
    text: 'das Haus',
    rate: 1,
    thenSlow: 0.6,
    deck: { deckId: 'deck-1', name: 'haus.mp3' },
  })
  const played: { rate: number; thenSlow?: number }[] = []
  let spoke = false
  await deckSpeech.runSpeechPlan(plan, {
    playDeck: async (_deckId: string, _name: string, rate: number, opts?: { thenSlow?: number }) => {
      played.push({ rate, thenSlow: opts?.thenSlow })
      return 'ended'
    },
    speakText: async () => {
      spoke = true
    },
  })
  assert.deepEqual(played, [{ rate: 1, thenSlow: 0.6 }])
  assert.equal(spoke, false)

  const fallback: { rate: number; thenSlow: boolean }[] = []
  const plain = deckSpeech.speechPlan({ german: 'Haus' }, 1, 0.6)
  assert.equal(plain.deck, undefined)
  await deckSpeech.runSpeechPlan(plain, {
    playDeck: async () => {
      throw new Error('no deck file')
    },
    speakText: async (_text: string, rate: number, thenSlow: boolean) => {
      fallback.push({ rate, thenSlow })
    },
  })
  assert.deepEqual(fallback, [{ rate: 1, thenSlow: true }])
})

check('例句原声按牌组文件播放，没有文件的句子不补', () => {
  assert.deepEqual(
    deckSpeech.exampleClips(
      [{ audioName: ' s1.mp3 ' }, {}, { audioName: 's2.mp3' }, { audioName: 's3.mp3' }, { audioName: 's4.mp3' }],
      'deck-1',
    ),
    ['s1.mp3', 's2.mp3', 's3.mp3'],
  )
  assert.deepEqual(deckSpeech.exampleClips([{ audioName: 's1.mp3' }], undefined), [])
})

check('已导入牌组按原顺序取下一批，不打乱', () => {
  const notes = [
    { guid: 'b' },
    { guid: 'c' },
    { guid: 'a' },
  ]
  assert.deepEqual(
    deckOrder.notesInDeckOrder(notes, ['c', 'a', 'b']).map((note: { guid: string }) => note.guid),
    ['c', 'a', 'b'],
  )
  assert.deepEqual(
    deckOrder.takeInDeckOrder(notes, ['c', 'a', 'b'], 2, 'c').map((note: { guid: string }) => note.guid),
    ['a', 'b'],
  )
})

await checkAsync('大小写不对时不朗读，也不能翻到下一个', async () => {
  let played = false
  assert.equal(await copyPlayback.finishAccurateCopy({
    typed: 'haus',
    text: 'Haus',
    autoSpeak: true,
    slowRate: 0.6,
    play: async () => {
      played = true
    },
  }), false)
  assert.equal(played, false)
})

await checkAsync('没抄完或不对时不朗读，也不能翻到下一个', async () => {
  let played = false
  const play = async () => {
    played = true
  }
  assert.equal(await copyPlayback.finishAccurateCopy({
    typed: 'Hau',
    text: 'Haus',
    autoSpeak: true,
    slowRate: 0.6,
    play,
  }), false)
  assert.equal(await copyPlayback.finishAccurateCopy({
    typed: 'Hause',
    text: 'Haus',
    autoSpeak: true,
    slowRate: 0.6,
    play,
  }), false)
  assert.equal(played, false)
})

await checkAsync('抄对后先等慢速朗读结束，才允许进入下一个', async () => {
  const calls: { text: string; rate: number }[] = []
  let settled = false
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  const pending = copyPlayback.finishAccurateCopy({
    typed: ' der Test ',
    text: 'der Test',
    autoSpeak: true,
    slowRate: 0.6,
    sourceDeckId: 'deck-1',
    audioName: 'test.mp3',
    play: async (cue: { text: string; rate: number; sourceDeckId?: string; audioName?: string }) => {
      calls.push({ text: cue.text, rate: cue.rate })
      assert.equal(cue.sourceDeckId, 'deck-1')
      assert.equal(cue.audioName, 'test.mp3')
      await gate
    },
  }).then((ready: boolean) => {
    settled = true
    return ready
  })
  await Promise.resolve()
  assert.equal(settled, false)
  assert.deepEqual(calls, [{ text: 'der Test', rate: 0.6 }])
  release()
  assert.equal(await pending, true)
  assert.equal(calls.length, 1)
})

await checkAsync('关掉自动朗读时，抄对后不播放并立刻可以翻页', async () => {
  let played = false
  await copyPlayback.afterCorrectCopy({
    autoSpeak: false,
    text: 'der Punkt',
    slowRate: 0.6,
    play: async () => {
      played = true
    },
  })
  assert.equal(played, false)
})

await server.close()
if (failed) {
  console.error(`${failed} 项失败`)
  process.exit(1)
}
console.log('phase1 检查通过')

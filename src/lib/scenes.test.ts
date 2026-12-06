import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  BAKERY_SCENE,
  BUS_SCENE,
  CAFE_SCENE,
  DIRECTIONS_SCENE,
  GREETING_SCENE,
  SCENES,
  lineById,
  sceneById,
} from '../data/scenes'
import {
  practiceSentencesFromSceneOnly,
  sceneClozeItems,
  sceneListenItems,
  sceneMatchPairs,
  scenePracticeQueue,
  speakablePhrase,
  splitHighlight,
  SCENE_STEPS,
  nextSceneStep,
} from './scenes'

const root = join(import.meta.dirname, '../..')

describe('生活场景 locked content', () => {
  it('exposes the five locked scenes in order', () => {
    expect(SCENES.map((s) => s.id)).toEqual(['greeting', 'bakery', 'cafe', 'directions', 'bus'])
    expect(sceneById('cafe')).toBe(CAFE_SCENE)
    expect(sceneById('directions')).toBe(DIRECTIONS_SCENE)
    expect(sceneById('bus')).toBe(BUS_SCENE)
  })

  it('keeps greeting German lines and glosses exact', () => {
    expect(GREETING_SCENE.title).toBe('第一次打招呼')
    expect(GREETING_SCENE.hook).toBe('你刚到德国，第一次和同学打招呼。')
    expect(GREETING_SCENE.tip).toBe('和同学之间用 du。')
    expect(GREETING_SCENE.recap).toBe('你现在可以用德语打招呼、说出自己的名字，并问对方近况。')
    expect(GREETING_SCENE.lines.map((l) => l.de)).toEqual([
      'Guten Tag! Ich heiße Anna. Und du?',
      'Hallo! Ich heiße Ben. Freut mich.',
      "Freut mich auch. Wie geht’s?",
      'Gut, danke. Und dir?',
      'Auch gut, danke!',
    ])
    // typographic apostrophe in geht’s
    expect(GREETING_SCENE.lines[2].de).toContain('geht\u2019s')
    expect(GREETING_SCENE.phrases.map((p) => [p.de, p.zh])).toEqual([
      ['Guten Tag', '你好（日安，较正式）'],
      ['Hallo', '你好（较随意）'],
      ['Ich heiße \u2026', '我叫……'],
      ['Und du?', '你呢？'],
      ['Freut mich.', '很高兴认识你。'],
      ['Freut mich auch.', '我也很高兴认识你。'],
      ['Wie geht\u2019s?', '你好吗？'],
      ['Gut, danke.', '很好，谢谢。'],
      ['Und dir?', '你呢？（问候近况时）'],
      ['Auch gut, danke!', '也很好，谢谢！'],
    ])
  })

  it('keeps bakery German lines and glosses exact', () => {
    expect(BAKERY_SCENE.title).toBe('在面包店')
    expect(BAKERY_SCENE.hook).toBe('你走进一家德国面包店，想买面包。')
    expect(BAKERY_SCENE.tip).toBe('在商店里对店员用 Sie（您），不要用 du。')
    expect(BAKERY_SCENE.recap).toBe('你现在可以在面包店用德语点一条面包和两个小面包卷。')
    expect(BAKERY_SCENE.lines.map((l) => `${l.speaker}|${l.de}`)).toEqual([
      '店员|Guten Morgen! Kann ich Ihnen helfen?',
      '你|Ja, ich hätte gern ein Brot und zwei Brötchen, bitte.',
      '店员|Hier, bitte. Das macht drei Euro zwanzig.',
      '你|Danke schön!',
      '店员|Bitte schön! Einen schönen Tag!',
    ])
    expect(BAKERY_SCENE.phrases.map((p) => [p.de, p.zh])).toEqual([
      ['Guten Morgen', '早上好'],
      ['Kann ich Ihnen helfen?', '我可以帮您吗？'],
      ['ich hätte gern \u2026', '我想要……（点餐时更礼貌）'],
      ['das Brot', '面包（一条/大块）'],
      ['das Brötchen', '小面包、面包卷'],
      ['Hier, bitte.', '给您。'],
      ['Das macht \u2026', '一共是……'],
      ['drei Euro zwanzig', '三欧元二十分'],
      ['Danke schön!', '非常感谢！'],
      ['Bitte schön!', '不客气！'],
      ['Einen schönen Tag!', '祝你今天愉快！'],
    ])
  })
})

describe('scene practice sourcing', () => {
  it('builds match pairs only from scene phrases', () => {
    for (const scene of SCENES) {
      const pairs = sceneMatchPairs(scene)
      expect(pairs.length).toBeGreaterThanOrEqual(2)
      for (const pair of pairs) {
        expect(scene.phrases.some((p) => p.de === pair.german && p.zh === pair.zh)).toBe(true)
      }
    }
  })

  it('sources cloze and listen sentences only from dialogue', () => {
    for (const scene of SCENES) {
      const cloze = sceneClozeItems(scene)
      const listen = sceneListenItems(scene)
      const queue = scenePracticeQueue(scene)
      expect(cloze.length).toBeGreaterThan(0)
      expect(listen.length).toBeGreaterThan(0)
      expect(queue.length).toBe(cloze.length + listen.length)
      const sentences = [...cloze, ...listen].map((item) => item.sentence.de)
      expect(practiceSentencesFromSceneOnly(scene, sentences)).toBe(true)
      for (const item of cloze) {
        const phrase = scene.phrases.find((p) => p.id === item.phraseId)
        expect(phrase).toBeTruthy()
        expect(lineById(scene, phrase!.lineId)?.de).toBe(item.sentence.de)
      }
      for (const item of listen) {
        expect(lineById(scene, item.lineId)?.de).toBe(item.sentence.de)
      }
    }
  })

  it('does not invent extra practice sentences beyond the dialogue', () => {
    const invented = practiceSentencesFromSceneOnly(GREETING_SCENE, [
      'Guten Tag! Ich heiße Anna. Und du?',
      'Extra invented sentence.',
    ])
    expect(invented).toBe(false)
  })
})

describe('scene navigation helpers', () => {
  it('walks cover → dialogue → phrases → practice → recap', () => {
    expect(SCENE_STEPS).toEqual(['cover', 'dialogue', 'phrases', 'practice', 'recap'])
    expect(nextSceneStep('cover')).toBe('dialogue')
    expect(nextSceneStep('dialogue')).toBe('phrases')
    expect(nextSceneStep('phrases')).toBe('practice')
    expect(nextSceneStep('practice')).toBe('recap')
    expect(nextSceneStep('recap')).toBeNull()
  })

  it('splits color-only highlights without rewriting the line', () => {
    const line = BAKERY_SCENE.lines[1].de
    const parts = splitHighlight(line, 'Brot')
    expect(parts.before + parts.match + parts.after).toBe(line)
    expect(parts.match).toBe('Brot')
    expect(speakablePhrase('Ich heiße \u2026')).toBe('Ich heiße')
  })
})

describe('homepage and player wiring', () => {
  it('keeps scene player available while study home is course-first', () => {
    const study = readFileSync(join(root, 'src/pages/Study.tsx'), 'utf8')
    const path = readFileSync(join(root, 'src/components/CoursePath.tsx'), 'utf8')
    const app = readFileSync(join(root, 'src/App.tsx'), 'utf8')
    expect(app).toContain('scene/:id')
    expect(study).toContain('CourseHomeCard')
    expect(path).toContain('A1_COURSE.title')
    expect(path).toContain('course-path')
    expect(study).not.toContain('生活场景')
    expect(study).not.toContain('SCENES.map')
  })

  it('registers the scene player route and locked step labels', () => {
    const app = readFileSync(join(root, 'src/App.tsx'), 'utf8')
    const player = readFileSync(join(root, 'src/pages/ScenePlayer.tsx'), 'utf8')
    expect(app).toContain('scene/:id')
    expect(app).toContain('ScenePlayer')
    expect(player).toContain('看看这些词')
    expect(player).toContain('练一练')
    expect(player).toContain('回到学习模式')
    expect(player).toContain('跳过此题')
    expect(player).toContain('ShadowRead')
    expect(player).toContain('capsuleChrome')
    expect(player).toContain('sceneMatchPairs')
    expect(player).toContain('scenePracticeQueue')
  })
})

describe('new COM-17 scenes integrity', () => {
  const newcomers = [CAFE_SCENE, DIRECTIONS_SCENE, BUS_SCENE]

  it('keeps cafe / directions / bus locked titles and lines', () => {
    expect(CAFE_SCENE.title).toBe('在咖啡馆')
    expect(CAFE_SCENE.hook).toBe('你走进一家咖啡馆，想点一杯咖啡和一块蛋糕。')
    expect(CAFE_SCENE.lines.map((l) => `${l.speaker}|${l.de}`)).toEqual([
      '店员|Guten Tag! Was möchten Sie?',
      '你|Ich hätte gern einen Kaffee und ein Stück Kuchen, bitte.',
      '店员|Mit Milch?',
      '你|Ja, bitte. Und ein Wasser.',
      '店员|Das macht vier Euro fünfzig. Bar oder mit Karte?',
      '你|Mit Karte, bitte. Danke schön!',
      '店员|Bitte schön!',
    ])
    expect(DIRECTIONS_SCENE.title).toBe('问路')
    expect(DIRECTIONS_SCENE.lines.map((l) => `${l.speaker}|${l.de}`)).toEqual([
      '你|Entschuldigung! Wo ist der Bahnhof, bitte?',
      '路人|Gehen Sie geradeaus, dann links.',
      '你|Ist es weit?',
      '路人|Nein, nur fünf Minuten. An der Ampel links.',
      '你|Vielen Dank!',
      '路人|Gern geschehen!',
    ])
    expect(BUS_SCENE.title).toBe('坐公交车')
    expect(BUS_SCENE.lines.map((l) => `${l.speaker}|${l.de}`)).toEqual([
      '司机|Guten Tag! Wohin möchten Sie?',
      '你|Eine Fahrkarte zum Bahnhof, bitte.',
      '司机|Einmal oder hin und zurück?',
      '你|Einmal, bitte. Was kostet das?',
      '司机|Das macht zwei Euro achtzig.',
      '你|Hier, bitte. Danke schön!',
      '司机|Bitte schön! Gute Fahrt!',
    ])
  })

  it('has valid phrase lineIds and highlight substrings', () => {
    for (const scene of newcomers) {
      for (const phrase of scene.phrases) {
        const line = lineById(scene, phrase.lineId)
        expect(line, `${scene.id}:${phrase.id}`).toBeTruthy()
        expect(line!.de.includes(phrase.highlight) || line!.de.toLocaleLowerCase('de').includes(phrase.highlight.toLocaleLowerCase('de'))).toBe(true)
      }
      const sentences = scenePracticeQueue(scene).map((item) => item.sentence.de)
      expect(practiceSentencesFromSceneOnly(scene, sentences)).toBe(true)
    }
  })

  it('wires routes for the three new scenes', () => {
    const app = readFileSync(join(root, 'src/App.tsx'), 'utf8')
    expect(app).toContain('scene/:id')
    expect(app).toContain('CoursePlayer')
    // 场景课改走课程路径 /course/:unitId → ScenePlayer?courseUnit=
    const player = readFileSync(join(root, 'src/pages/ScenePlayer.tsx'), 'utf8')
    expect(player).toContain('courseUnit')
  })
})

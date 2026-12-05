import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { A1_COURSE, A1_UNITS, itemsThroughUnit } from '../data/courses/a1-path'
import {
  buildUnitPractice,
  practiceUsesOnlyLockedGerman,
  unitPracticeItemIdsBelongToUnit,
} from './course-practice'

const root = join(import.meta.dirname, '../..')

const LOCKED_SNAPSHOT: Record<
  string,
  { title: string; hook: string; tip: string; recap: string; items: [string, string, string, string, string][] }
> = {
  'a1-01-greetings': {
    title: '打招呼',
    hook: '你刚开始学德语，先学会一天里最常用的问候和道别。',
    tip: '早上用 Guten Morgen，白天用 Guten Tag，晚上见面用 Guten Abend，睡前用 Gute Nacht。和同学、朋友之间用 Hallo 和 Tschüss 就很自然。',
    recap: '你现在可以用德语打招呼，也可以说再见。',
    items: [
      ['hallo', 'Hallo', '你好', 'Hallo!', '你好！'],
      ['guten-morgen', 'Guten Morgen', '早上好', 'Guten Morgen!', '早上好！'],
      ['guten-tag', 'Guten Tag', '你好（日间通用）', 'Guten Tag!', '你好！'],
      ['guten-abend', 'Guten Abend', '晚上好', 'Guten Abend!', '晚上好！'],
      ['gute-nacht', 'Gute Nacht', '晚安', 'Gute Nacht!', '晚安！'],
      ['tschuess', 'Tschüss', '再见（口语）', 'Tschüss!', '再见！'],
      ['bis-bald', 'Bis bald', '回头见', 'Bis bald!', '回头见！'],
      ['bis-morgen', 'Bis morgen', '明天见', 'Bis morgen!', '明天见！'],
    ],
  },
  'a1-02-courtesy': {
    title: '谢谢和对不起',
    hook: '会打招呼以后，再学会谢谢、请，以及道歉。',
    tip: '对朋友用 Wie geht es dir? 和 Und dir?；dir 是“你”的形式。Es tut mir leid 比 Entschuldigung 更郑重一些。',
    recap: '你现在可以说谢谢、不客气，也可以问候对方近况，或表示抱歉。',
    items: [
      ['danke', 'Danke', '谢谢', 'Danke!', '谢谢！'],
      ['danke-schoen', 'Danke schön', '多谢', 'Danke schön!', '非常感谢！'],
      ['bitte', 'Bitte', '请；不客气', 'Bitte!', '请！／不客气！'],
      ['entschuldigung', 'Entschuldigung', '打扰一下；对不起', 'Entschuldigung!', '打扰一下！'],
      ['es-tut-mir-leid', 'Es tut mir leid', '很抱歉', 'Es tut mir leid.', '很抱歉。'],
      ['wie-geht-es-dir', 'Wie geht es dir?', '你好吗？', 'Wie geht es dir?', '你好吗？'],
      ['mir-geht-es-gut', 'Mir geht es gut', '我很好', 'Mir geht es gut.', '我很好。'],
      ['und-dir', 'Und dir?', '你呢？', 'Und dir?', '你呢？'],
    ],
  },
  'a1-03-pronouns': {
    title: '我、你、他',
    hook: '要介绍自己，或说起别人，先把人称代词记牢。',
    tip: '大写的 Sie 是尊称“您”；小写的 sie 是“她”。打字时请保留正确的大小写。这一课的 ihr 先记“你们”。',
    recap: '你现在可以说“我、你、他、我们”，并分清 du 和 Sie。',
    items: [
      ['ich', 'ich', '我', 'Ich bin Anna.', '我是安娜。'],
      ['du', 'du', '你', 'Du bist Ben.', '你是本。'],
      ['er', 'er', '他', 'Er ist hier.', '他在这里。'],
      ['sie', 'sie', '她', 'Sie ist hier.', '她在这里。'],
      ['es', 'es', '它', 'Es ist gut.', '这很好。'],
      ['wir', 'wir', '我们', 'Wir sind hier.', '我们在这里。'],
      ['ihr', 'ihr', '你们', 'Ihr seid hier.', '你们在这里。'],
      ['Sie', 'Sie', '您', 'Sie sind hier.', '您在这里。'],
    ],
  },
  'a1-04-questions': {
    title: '问一问',
    hook: '想了解对方，先学会最常用的问句开头。',
    tip: '问人用 wer，问事物用 was，问地点用 wo；问来处用 woher，问去向用 wohin。',
    recap: '你现在可以问“谁、什么、在哪里、什么时候、为什么、怎样”。',
    items: [
      ['wer', 'wer', '谁', 'Wer bist du?', '你是谁？'],
      ['was', 'was', '什么', 'Was ist das?', '这是什么？'],
      ['wo', 'wo', '在哪里', 'Wo bist du?', '你在哪里？'],
      ['woher', 'woher', '从哪里来', 'Woher kommst du?', '你从哪里来？'],
      ['wohin', 'wohin', '到哪里去', 'Wohin gehst du?', '你去哪里？'],
      ['wann', 'wann', '什么时候', 'Wann ist das?', '那是什么时候？'],
      ['warum', 'warum', '为什么', 'Warum bist du hier?', '你为什么在这里？'],
      ['wie', 'wie', '怎样', 'Wie heißt du?', '你叫什么名字？'],
    ],
  },
  'a1-05-particles': {
    title: '是与不是',
    hook: '会问以后，还要会回答是或不是，并加上简单的语气词。',
    tip: 'nicht 用来否定。hier 是“这里”，dort 是“那边”。',
    recap: '你现在可以说是或不是，也可以说“也、只、很、这里、那边”。',
    items: [
      ['ja', 'ja', '是的', 'Ja.', '是的。'],
      ['nein', 'nein', '不是', 'Nein.', '不是。'],
      ['nicht', 'nicht', '不（否定）', 'Das ist nicht gut.', '这不好。'],
      ['auch', 'auch', '也', 'Ich bin auch hier.', '我也在这里。'],
      ['nur', 'nur', '只', 'Nur du bist hier.', '只有你在这里。'],
      ['sehr', 'sehr', '很', 'Das ist sehr gut.', '这很好。'],
      ['hier', 'hier', '这里', 'Ich bin hier.', '我在这里。'],
      ['dort', 'dort', '那边', 'Er ist dort.', '他在那边。'],
    ],
  },
  'a1-06-time': {
    title: '今天和明天',
    hook: '约时间、说计划，先把今天、明天这些词用起来。',
    tip: '小写 morgen 在这里表示“明天”；der Morgen 才是“早上”，这一课先学时间副词。Gestern war ich hier. 里的 war 只是句子需要的形式，这一课不单独考这个词。',
    recap: '你现在可以说今天、明天、昨天、现在，也可以说总是、经常、有时候、从不。',
    items: [
      ['heute', 'heute', '今天', 'Heute bin ich hier.', '今天我在这里。'],
      ['morgen', 'morgen', '明天', 'Morgen bin ich hier.', '明天我在这里。'],
      ['gestern', 'gestern', '昨天', 'Gestern war ich hier.', '昨天我在这里。'],
      ['jetzt', 'jetzt', '现在', 'Ich bin jetzt hier.', '我现在在这里。'],
      ['immer', 'immer', '总是', 'Ich bin immer hier.', '我总是在这里。'],
      ['oft', 'oft', '经常', 'Ich bin oft hier.', '我经常在这里。'],
      ['manchmal', 'manchmal', '有时候', 'Ich bin manchmal hier.', '我有时候在这里。'],
      ['nie', 'nie', '从不', 'Ich bin nie dort.', '我从不在那边。'],
    ],
  },
}

describe('course schema locked snapshot', () => {
  it('loads course title and fifteen units', () => {
    expect(A1_COURSE.id).toBe('a1-path')
    expect(A1_COURSE.title).toBe('A1 日常入门')
    expect(A1_COURSE.description).toBe(
      '从打招呼开始，按顺序完成每一课。词句、生活场景、听写和练习都在这条课程里；系统会复习你学过的内容，并记下错题让你巩固。',
    )
    expect(A1_COURSE.units).toEqual([
      'a1-01-greetings',
      'a1-02-courtesy',
      'a1-scene-greeting',
      'a1-03-pronouns',
      'a1-04-questions',
      'a1-scene-directions',
      'a1-05-particles',
      'a1-06-time',
      'a1-skill-spell',
      'a1-skill-numbers',
      'a1-practice-match',
      'a1-practice-sentences',
      'a1-scene-cafe',
      'a1-scene-bakery',
      'a1-scene-bus',
    ])
  })

  it('matches locked German/Chinese for every words unit file', () => {
    const words = A1_UNITS.filter((u) => u.kind === 'words')
    expect(words).toHaveLength(6)
    for (const unit of words) {
      const snap = LOCKED_SNAPSHOT[unit.id]
      expect(snap, unit.id).toBeTruthy()
      expect(unit.kind).toBe('words')
      expect(unit.title).toBe(snap.title)
      expect(unit.hook).toBe(snap.hook)
      expect(unit.tip).toBe(snap.tip)
      expect(unit.recap).toBe(snap.recap)
      expect(unit.items!.map((i) => [i.id, i.german, i.zh, i.sentenceDe, i.sentenceZh])).toEqual(snap.items)

      const file = JSON.parse(
        readFileSync(join(root, `src/data/courses/a1-path/units/${unit.id}.json`), 'utf8')
      )
      expect(file.id).toBe(unit.id)
      expect(file.kind).toBe('words')
      expect(file.items.map((i: { german: string }) => i.german)).toEqual(snap.items.map((x) => x[1]))
    }
  })

  it('keeps locked Chinese for scene/skill/practice units', () => {
    const greeting = A1_UNITS.find((u) => u.id === 'a1-scene-greeting')!
    expect(greeting.kind).toBe('scene')
    expect(greeting.sceneId).toBe('greeting')
    expect(greeting.title).toBe('第一次打招呼')
    expect(greeting.hook).toBe('你刚到德国，第一次和同学打招呼。')
    expect(A1_UNITS.find((u) => u.id === 'a1-scene-directions')!.title).toBe('问路')
    expect(A1_UNITS.find((u) => u.id === 'a1-skill-spell')!.title).toBe('字母听写')
    expect(A1_UNITS.find((u) => u.id === 'a1-skill-numbers')!.title).toBe('数字训练')
    expect(A1_UNITS.find((u) => u.id === 'a1-practice-match')!.title).toBe('连线')
    expect(A1_UNITS.find((u) => u.id === 'a1-practice-sentences')!.title).toBe('句子补齐')
    expect(A1_UNITS.find((u) => u.id === 'a1-scene-cafe')!.title).toBe('在咖啡馆')
    expect(A1_UNITS.find((u) => u.id === 'a1-scene-bakery')!.title).toBe('在面包店')
    expect(A1_UNITS.find((u) => u.id === 'a1-scene-bus')!.title).toBe('坐公交车')
  })

  it('keeps sie / Sie case distinction', () => {
    const unit = A1_UNITS.find((u) => u.id === 'a1-03-pronouns')!
    const sie = unit.items!.find((i) => i.id === 'sie')!
    const Sie = unit.items!.find((i) => i.id === 'Sie')!
    expect(sie.german).toBe('sie')
    expect(sie.zh).toBe('她')
    expect(Sie.german).toBe('Sie')
    expect(Sie.zh).toBe('您')
  })
})

describe('course practice from locked sentences only', () => {
  it('builds ~16 prompts using only locked German from unlocked pool', () => {
    for (const unit of A1_UNITS.filter((u) => u.kind === 'words')) {
      const practice = buildUnitPractice(unit)
      expect(practice.length).toBe(16)
      expect(unitPracticeItemIdsBelongToUnit(unit, practice)).toBe(true)
      const pool = itemsThroughUnit(unit.order)
      expect(practiceUsesOnlyLockedGerman(unit, practice, pool)).toBe(true)
      for (const ex of practice) {
        expect(pool.some((p) => p.sentenceDe === ex.sentence.de)).toBe(true)
      }
    }
  })

  it('gives each word 1 comprehension + 1 production and no scored speak', () => {
    for (let n = 0; n < 5; n++) {
      for (const unit of A1_UNITS.filter((u) => u.kind === 'words')) {
        const practice = buildUnitPractice(unit)
        expect(practice.some((ex) => ex.kind === 'speak')).toBe(false)
        for (const item of unit.items!) {
          const mine = practice.filter((ex) => ex.itemId === item.id)
          expect(mine.length).toBe(2)
          const kinds = mine.map((ex) => ex.kind)
          expect(kinds.some((k) => k === 'listen' || k === 'read')).toBe(true)
          expect(kinds.some((k) => k === 'write' || k === 'cloze' || k === 'tiles')).toBe(true)
          for (const ex of mine) {
            if (ex.kind === 'cloze') {
              expect(ex.answer === item.german || ex.answer.toLowerCase() === item.german.toLowerCase()).toBe(true)
            }
          }
        }
      }
    }
  })
})

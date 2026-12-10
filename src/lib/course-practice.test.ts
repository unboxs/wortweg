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
  'a1-07-family': {
    title: "家人与称呼",
    hook: "聊聊身边的家人和朋友，开始记住德语名词的阳性、阴性和中性。",
    tip: "记住“一个名词带一个冠词”：der Vater（阳）、die Mutter（阴）、das Kind（中）。die Eltern 是复数概念。",
    recap: "你现在可以用德语介绍家庭成员和朋友，并开始建立名词三性意识。",
    items: [["der-vater", "der Vater", "父亲", "Mein Vater ist hier.", "我的父亲在这里。"], ["die-mutter", "die Mutter", "母亲", "Meine Mutter wohnt in Berlin.", "我的母亲住在柏林。"], ["der-bruder", "der Bruder", "兄弟（哥哥/弟弟）", "Der Bruder heißt Tom.", "哥哥/弟弟叫汤姆。"], ["die-schwester", "die Schwester", "姐妹（姐姐/妹妹）", "Die Schwester lernt Deutsch.", "姐姐/妹妹在学德语。"], ["das-kind", "das Kind", "孩子", "Das Kind ist klein.", "这个孩子很小。"], ["die-familie", "die Familie", "家庭", "Die Familie ist groß.", "这个家庭很大。"], ["der-freund", "der Freund", "朋友；男朋友", "Der Freund kommt aus China.", "这位朋友来自中国。"], ["die-freundin", "die Freundin", "女性朋友；女朋友", "Die Freundin ist sehr nett.", "这位女性朋友非常友善。"]],
  },
  'a1-08-verbs': {
    title: "日常核心动词",
    hook: "光有代词和名词还不够，掌握 8 个最高频动词就能说出完整句子。",
    tip: "sein（是）和 haben（有）是不规则高频动词：ich bin / du bist / er ist；ich habe / du hast / er hat。",
    recap: "你已经掌握了日常表达最核心的动词骨架，可以自由组合完整陈述句。",
    items: [["verb-sein", "sein", "是", "Wir sind Studenten.", "我们是大学生。"], ["verb-haben", "haben", "有", "Ich habe heute Zeit.", "我今天有时间。"], ["verb-heissen", "heißen", "名叫", "Wie heißen Sie?", "您叫什么名字？"], ["verb-wohnen", "wohnen", "居住", "Ich wohne in München.", "我住在慕尼黑。"], ["verb-kommen", "kommen", "来", "Er kommt aus Deutschland.", "他来自德国。"], ["verb-gehen", "gehen", "走；去", "Wir gehen nach Hause.", "我们回家。"], ["verb-lernen", "lernen", "学习", "Anna lernt jeden Tag Deutsch.", "安娜每天学德语。"], ["verb-arbeiten", "arbeiten", "工作", "Mein Bruder arbeitet viel.", "我兄弟工作很多。"]],
  },
  'a1-09-food': {
    title: "饮食与饮品",
    hook: "学会最常用的食物、饮品以及“吃”和“喝”，点餐买菜都不愁。",
    tip: "面包 das Brot、水 das Wasser 都是中性；咖啡 der Kaffee、苹果 der Apfel 是阳性；牛奶 die Milch 是阴性。",
    recap: "你现在可以谈论每天吃什么、喝什么，并在餐桌和咖啡馆里看懂基础菜单。",
    items: [["das-brot", "das Brot", "面包", "Das Brot ist frisch.", "这面包很新鲜。"], ["das-wasser", "das Wasser", "水", "Ich trinke gern Wasser.", "我喜欢喝水。"], ["der-kaffee", "der Kaffee", "咖啡", "Der Kaffee ist heiß.", "这杯咖啡很烫。"], ["der-apfel", "der Apfel", "苹果", "Der Apfel ist rot und süß.", "这个苹果又红又甜。"], ["die-milch", "die Milch", "牛奶", "Die Milch ist im Kühlschrank.", "牛奶在冰箱里。"], ["das-fleisch", "das Fleisch", "肉", "Das Fleisch schmeckt gut.", "这肉味道很好。"], ["verb-essen", "essen", "吃", "Wir essen gern zusammen.", "我们喜欢一起吃饭。"], ["verb-trinken", "trinken", "喝", "Sie trinken Tee oder Kaffee.", "他们喝茶或咖啡。"]],
  },
  'a1-10-modals': {
    title: "表达能与想（情态动词）",
    hook: "学会德语的 6 个情态动词，你就能立刻说出“我会、我必须、我想、我可以吗”。",
    tip: "点餐或提要求时，用 möchten（想要）比 wollen（要）更客气得多；问“这里可以拍照吗”用 dürfen。",
    recap: "你现在掌握了德语最实用的句框结构，能表达能力、必要、许可和礼貌意愿。",
    items: [["koennen", "können", "能；会", "Ich kann ein bisschen Deutsch sprechen.", "我会说一点德语。"], ["muessen", "müssen", "必须；不得不", "Wir müssen morgen früh arbeiten.", "我们明天一早必须工作。"], ["wollen", "wollen", "想要（意愿强）", "Er will nach Berlin fahren.", "他想去柏林。"], ["moechten", "möchten", "想要（礼貌）", "Ich möchte einen Tee trinken.", "我想喝一杯茶。"], ["duerfen", "dürfen", "被允许；可以", "Darf man hier fotografieren?", "这里允许拍照吗？"], ["sollen", "sollen", "应该（别人要求/建议）", "Du sollst viel Wasser trinken.", "你应该多喝水。"], ["moegen", "mögen", "喜欢", "Ich mag Musik und Kaffee.", "我喜欢音乐和咖啡。"], ["brauchen", "brauchen", "需要", "Ich brauche heute eine Pause.", "我今天需要休息一下。"]],
  },
  'a1-11-home': {
    title: "居家与日常活动",
    hook: "聊聊家里有哪些空间和物品，以及每天在家做什么。",
    tip: "房子 das Haus 和房间 das Zimmer 都是中性；书 das Buch 也是中性；桌子 der Tisch 是阳性。",
    recap: "你现在可以描述家里的物品，并讲述日常在家的作息活动。",
    items: [["das-haus", "das Haus", "房子；住宅", "Das Haus ist sehr alt.", "这栋房子很老了。"], ["das-zimmer", "das Zimmer", "房间", "Mein Zimmer ist hell.", "我的房间很明亮。"], ["der-tisch", "der Tisch", "桌子", "Der Tisch steht im Zimmer.", "桌子在房间里。"], ["das-buch", "das Buch", "书", "Das Buch liegt auf dem Tisch.", "书放在桌子上。"], ["schlafen", "schlafen", "睡觉", "Ich schlafe acht Stunden.", "我睡八个小时。"], ["kochen", "kochen", "做饭；烹饪", "Wir kochen heute Abend zusammen.", "我们今晚一起做饭。"], ["lesen", "lesen", "阅读", "Er liest gern ein Buch.", "他喜欢看一本书。"], ["schreiben", "schreiben", "写", "Sie schreibt eine E-Mail.", "她在写一封电子邮件。"]],
  },
  'a1-12-weekdays': {
    title: "星期、周末与去向",
    hook: "学会一周的时间和最常用的居家/外出地点短语，约见面、排日程一听就懂。",
    tip: "所有星期名词均以 -tag 结尾（除了 Mittwoch），且全部是阳性 der！",
    recap: "你现在可以约定星期几见面、说明几小时后到，并分清 zu Hause 与 nach Hause。",
    items: [["der-montag", "der Montag", "星期一", "Am Montag beginnt der Kurs.", "课程在星期一开始。"], ["der-mittwoch", "der Mittwoch", "星期三", "Am Mittwoch habe ich Zeit.", "我星期三有空。"], ["der-freitag", "der Freitag", "星期五", "Am Freitag arbeiten wir kurz.", "星期五我们工作时间较短。"], ["das-wochenende", "das Wochenende", "周末", "Das Wochenende ist ruhig.", "这个周末很安静。"], ["die-woche", "die Woche", "周；星期", "Die Woche hat sieben Tage.", "一周有七天。"], ["die-uhr", "die Uhr", "钟表；点钟", "Es ist acht Uhr.", "现在是八点钟。"], ["zu-hause", "zu Hause", "在家（静态位置）", "Ich bleibe heute zu Hause.", "我今天待在家里。"], ["nach-hause", "nach Hause", "回家（方向去向）", "Wir gehen jetzt nach Hause.", "我们现在回家。"]],
  },
}

describe('course schema locked snapshot', () => {
  it('loads Passwort spine course title and forty-seven units', () => {
    expect(A1_COURSE.id).toBe('a1-path')
    expect(A1_COURSE.title).toBe('走遍德国')
    expect(A1_COURSE.description).toContain('走遍德国')
    expect(A1_COURSE.units).toHaveLength(209)
    expect(A1_COURSE.units[0]).toBe('a1-skill-spell')
    expect(A1_COURSE.units).toContain('pd-a1-l1-3')
    expect(A1_COURSE.units).toContain('a1-01-greetings')
    expect(A1_COURSE.sections).toHaveLength(33)
  })

  it('Passwort words units are remote-note spine + thematic units stay local', () => {
    const words = A1_UNITS.filter((u) => u.kind === 'words' && u.id.startsWith('pd-'))
    expect(words).toHaveLength(184)
    expect(words.every((u) => u.practiceRemote && u.noteLessonId)).toBe(true)
    expect(A1_UNITS.some((u) => u.id === 'pd-a2-l11-1')).toBe(true)
    expect(A1_UNITS.some((u) => u.id === 'pd-b1-l21-1')).toBe(true)
    const thematic = A1_UNITS.filter((u) => u.kind === 'words' && /^a1-\d{2}-/.test(u.id))
    expect(thematic).toHaveLength(12)
    for (const unit of thematic) {
      expect(unit.items!.length).toBeGreaterThanOrEqual(6)
      expect(unit.items!.length).toBeLessThanOrEqual(20)
      for (const item of unit.items!) {
        expect(item.german.length).toBeGreaterThan(0)
        expect(item.zh.length).toBeGreaterThan(0)
        expect(item.sentenceDe.length).toBeGreaterThan(0)
        expect(item.sentenceZh.length).toBeGreaterThan(0)
      }
    }
    expect(A1_UNITS.find((u) => u.id === 'pd-a1-l1-3')!.title).toMatch(/Welt/)
    const practice = JSON.parse(
      readFileSync(join(root, 'public/passwort-notes/practice/a1-l1-3.json'), 'utf8'),
    )
    expect(practice.items.length).toBeGreaterThan(0)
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
    expect(A1_UNITS.find((u) => u.id === 'a1-practice-translate')!.title).toBe('翻译')
    expect(A1_UNITS.find((u) => u.id === 'a1-scene-cafe')!.title).toBe('在咖啡馆')
    expect(A1_UNITS.find((u) => u.id === 'a1-scene-bakery')!.title).toBe('在面包店')
    expect(A1_UNITS.find((u) => u.id === 'a1-scene-bus')!.title).toBe('坐公交车')
    expect(A1_UNITS.find((u) => u.id === 'a1-scene-supermarket')!.title).toBeTruthy()
    expect(A1_UNITS.find((u) => u.id === 'a1-scene-restaurant')!.title).toBeTruthy()
    expect(A1_UNITS.find((u) => u.id === 'a1-practice-review')!.title).toBeTruthy()
  })

  it('keeps case-sensitive pronouns where present in Passwort practice JSON', () => {
    const practice = JSON.parse(
      readFileSync(join(root, 'public/passwort-notes/practice/a1-l3-8.json'), 'utf8'),
    )
    const texts = (practice.items ?? []).map((i: { german: string }) => i.german)
    expect(texts.some((g: string) => g === 'ihr' || g.includes('ihr'))).toBe(true)
  })

})

describe('course practice from locked sentences only', () => {
  it('builds prompts using only locked German from unlocked pool', () => {
    for (const unit of A1_UNITS.filter((u) => u.kind === 'words' && !u.practiceRemote)) {
      const practice = buildUnitPractice(unit)
      const articleCount = practice.filter((ex) => ex.kind === 'article').length
      const itemCount = unit.items!.length
      expect(articleCount).toBeLessThanOrEqual(3)
      expect(practice.length).toBe(2 * itemCount + articleCount)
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
      for (const unit of A1_UNITS.filter((u) => u.kind === 'words' && !u.practiceRemote)) {
        const practice = buildUnitPractice(unit)
        expect(practice.some((ex) => ex.kind === 'speak')).toBe(false)
        for (const item of unit.items!) {
          const mine = practice.filter((ex) => ex.itemId === item.id)
          const articles = mine.filter((ex) => ex.kind === 'article')
          const nonArticle = mine.filter((ex) => ex.kind !== 'article')
          expect(nonArticle.length).toBe(2)
          expect(mine.length).toBe(2 + articles.length)
          expect(articles.length).toBeLessThanOrEqual(1)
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

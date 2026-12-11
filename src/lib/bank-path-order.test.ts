import { describe, expect, it } from 'vitest'
import type { BankCategory, BankEntry } from '../types'
import { bankLearnedKey } from './bank-learned'
import {
  BANK_PATH_CHAPTER_NEW_SIZE,
  BANK_PATH_COMPOUND_FALSE_POSITIVES,
  BANK_PATH_BLOCKED_PARTS,
  BANK_PATH_MIN_PART_LENGTH,
  BANK_PATH_PREFIX_LIKE_PARTS,
  bankPathFromCategories,
  bankPathTopoSort,
  buildBankPathChapters,
  buildBankPathOrder,
  findCompoundParts,
  normalizeBankHead,
  stripBankArticle,
} from './bank-path-order'

function cat(id: string, entries: BankEntry[]): BankCategory {
  return { id, name: id, nameDe: id, entries }
}

function heads(categories: BankCategory[]): string[] {
  return buildBankPathOrder(categories).map((w) => normalizeBankHead(w.german))
}

describe('bank-path-order', () => {
  it('dedups by normalized head (case/article) and keeps first occurrence', () => {
    const categories = [
      cat('a', [
        { german: 'der Ball', zh: '球' },
        { german: '', zh: '空' },
        { german: 'Ball', zh: '球2' },
        { german: 'Kein Zh', zh: '' },
      ]),
      cat('b', [{ german: 'die BALL', zh: '球3' }]),
    ]
    const ordered = buildBankPathOrder(categories)
    expect(ordered).toHaveLength(1)
    expect(ordered[0].german).toBe('der Ball')
    expect(ordered[0].zh).toBe('球')
    expect(ordered[0].categoryId).toBe('a')
    expect(ordered[0].key).toBe(bankLearnedKey('a', 'der Ball'))
    expect(ordered[0].orderIndex).toBe(0)
  })

  it('chunks chapters of 20 with a smaller remainder', () => {
    const entries: BankEntry[] = Array.from({ length: 45 }, (_, i) => ({
      german: `Wort${i + 1}`,
      zh: `词${i + 1}`,
    }))
    const chapters = bankPathFromCategories([cat('a', entries)])
    expect(BANK_PATH_CHAPTER_NEW_SIZE).toBe(20)
    expect(chapters.map((c) => c.chapter)).toEqual([1, 2, 3])
    expect(chapters.map((c) => c.newWords.length)).toEqual([20, 20, 5])
    expect(chapters[0].newWords[0].orderIndex).toBe(0)
    expect(chapters[2].newWords[4].orderIndex).toBe(44)
  })

  it('places Eiskaffee after Eis and Kaffee', () => {
    const categories = [
      cat('a', [
        { german: 'der Eiskaffee', zh: '冰咖啡' },
        { german: 'das Eis', zh: '冰' },
        { german: 'der Kaffee', zh: '咖啡' },
      ]),
    ]
    expect(heads(categories)).toEqual(['eis', 'kaffee', 'eiskaffee'])
  })

  it('places Fußballplatz after Fuß, Ball and Platz', () => {
    const categories = [
      cat('a', [
        { german: 'der Fußballplatz', zh: '足球场' },
        { german: 'der Fuß', zh: '脚' },
        { german: 'der Ball', zh: '球' },
        { german: 'der Platz', zh: '场地' },
      ]),
    ]
    const order = heads(categories)
    expect(order.indexOf('fußballplatz')).toBe(3)
    expect(order.indexOf('fuß')).toBeLessThan(order.indexOf('fußballplatz'))
    expect(order.indexOf('ball')).toBeLessThan(order.indexOf('fußballplatz'))
    expect(order.indexOf('platz')).toBeLessThan(order.indexOf('fußballplatz'))
  })

  it('places Kindergarten after Kind and Garten', () => {
    const categories = [
      cat('a', [
        { german: 'der Kindergarten', zh: '幼儿园' },
        { german: 'das Kind', zh: '孩子' },
        { german: 'der Garten', zh: '花园' },
      ]),
    ]
    expect(heads(categories)).toEqual(['kind', 'garten', 'kindergarten'])
  })

  it('matches infinitive stems (Wohnzimmer, Waschmaschine)', () => {
    const categories = [
      cat('a', [
        { german: 'das Wohnzimmer', zh: '房间' },
        { german: 'wohnen', zh: '居住' },
        { german: 'das Zimmer', zh: '房间' },
      ]),
      cat('b', [
        { german: 'die Waschmaschine', zh: '洗衣机' },
        { german: 'waschen', zh: '洗' },
        { german: 'die Maschine', zh: '机器' },
      ]),
    ]
    const order = heads(categories)
    expect(order.indexOf('wohnzimmer')).toBe(2)
    expect(order.indexOf('waschmaschine')).toBe(5)
  })

  it('places Kühlschrank after kühl and Schrank', () => {
    const categories = [
      cat('a', [
        { german: 'der Kühlschrank', zh: '冰箱' },
        { german: 'kühl', zh: '凉的' },
        { german: 'der Schrank', zh: '柜子' },
      ]),
    ]
    expect(heads(categories)).toEqual(['kühl', 'schrank', 'kühlschrank'])
  })

  it('places a phrase containing Morgen after the lemma morgen', () => {
    const categories = [
      cat('a', [
        { german: 'Guten Morgen', zh: '早上好' },
        { german: 'morgen', zh: '明天' },
      ]),
    ]
    expect(heads(categories)).toEqual(['morgen', 'guten morgen'])
  })

  it('does not delay known false positives', () => {
    const categories = [
      cat('a', [
        { german: 'das Unternehmen', zh: '企业' },
        { german: 'unter', zh: '在…下' },
        { german: 'nehmen', zh: '拿' },
        { german: 'das Programm', zh: '程序' },
        { german: 'der Gehalt', zh: '工资' },
        { german: 'der Nachbar', zh: '邻居' },
        { german: 'das Besteck', zh: '餐具' },
        { german: 'der Donnerstag', zh: '星期四' },
      ]),
    ]
    const order = heads(categories)
    // Without the false-positive list, "unternehmen" would be pushed after
    // "unter" and "nehmen".
    expect(order.indexOf('unternehmen')).toBe(0)
    expect(order.indexOf('programm')).toBe(3)
    expect(order.indexOf('gehalt')).toBe(4)
    expect(order.indexOf('nachbar')).toBe(5)
    expect(order.indexOf('besteck')).toBe(6)
    expect(order.indexOf('donnerstag')).toBe(7)
    expect(BANK_PATH_COMPOUND_FALSE_POSITIVES).toContain('unternehmen')
    expect(BANK_PATH_COMPOUND_FALSE_POSITIVES).toContain('vielleicht')
    expect(BANK_PATH_COMPOUND_FALSE_POSITIVES).toContain('freitag')
    expect(BANK_PATH_COMPOUND_FALSE_POSITIVES).toContain('sonntag')
  })

  it('keeps words without bank parts in base position', () => {
    const categories = [
      cat('a', [
        { german: 'die Banane', zh: '香蕉' },
        { german: 'der Apfel', zh: '苹果' },
      ]),
    ]
    expect(heads(categories)).toEqual(['banane', 'apfel'])
  })

  it('is stable across repeated calls', () => {
    const categories = [
      cat('a', [
        { german: 'der Eiskaffee', zh: '冰咖啡' },
        { german: 'das Eis', zh: '冰' },
        { german: 'der Kaffee', zh: '咖啡' },
        { german: 'das Wohnzimmer', zh: '房间' },
        { german: 'wohnen', zh: '居住' },
        { german: 'das Zimmer', zh: '房间' },
      ]),
    ]
    const first = buildBankPathOrder(categories)
    const second = buildBankPathOrder(categories)
    expect(first).toEqual(second)
  })

  it('breaks synthetic cycles by keeping base order', () => {
    // 0 depends on 1, 1 depends on 0, 2 is free.
    const deps = [new Set([1]), new Set([0]), new Set<number>()]
    expect(bankPathTopoSort(3, deps)).toEqual([2, 0, 1])  // free node first, then base-order cycle break
    // Longer cycle: 0 -> 2 -> 1 -> 0.
    const deps2 = [new Set([2]), new Set([0]), new Set([1])]
    expect(bankPathTopoSort(3, deps2)).toEqual([0, 1, 2])
  })

  it('chunks chapters of 20 with a remainder last chapter', () => {
    const entries = Array.from({ length: 45 }, (_, i) => ({
      german: `Wort${i}`,
      zh: `词${i}`,
    }))
    const chapters = bankPathFromCategories([cat('a', entries)])
    expect(chapters).toHaveLength(3)
    expect(chapters[0].newWords).toHaveLength(20)
    expect(chapters[1].newWords).toHaveLength(20)
    expect(chapters[2].newWords).toHaveLength(5)
    expect(chapters[0].chapter).toBe(1)
    expect(chapters[2].chapter).toBe(3)
  })

  it('strips ein/eine for dedup', () => {
    const categories = [
      cat('a', [
        { german: 'ein Apfel', zh: '一个苹果' },
        { german: 'der Apfel', zh: '苹果' },
      ]),
    ]
    expect(heads(categories)).toEqual(['apfel'])
    expect(stripBankArticle('eine Banane')).toBe('Banane')
  })

 it('does not split das Wasser into was + er', () => {
   const categories = [
     cat('a', [
       { german: 'das Wasser', zh: '水' },
       { german: 'was', zh: '什么' },
       { german: 'er', zh: '他' },
     ]),
   ]
   expect(heads(categories)).toEqual(['wasser', 'was', 'er'])
 })

 it('does not split werden into wer + den (denn stem)', () => {
   const categories = [
     cat('a', [
       { german: 'werden', zh: '成为' },
       { german: 'wer', zh: '谁' },
       { german: 'denn', zh: '因为' },
       { german: 'den', zh: '定冠词' },
     ]),
   ]
   const order = heads(categories)
   expect(order.indexOf('werden')).toBe(0)
   expect(findCompoundParts('werden', new Set(['wer', 'denn', 'den']))).toBeNull()
 })

 it('does not split einfach, Messer or Eingang with short parts', () => {
   const lemmaSet = new Set(['das Ei', 'die Fach', 'die Mess', 'der Gang'])
   expect(findCompoundParts('einfach', lemmaSet)).toBeNull()
   expect(findCompoundParts('messer', lemmaSet)).toBeNull()
   expect(findCompoundParts('eingang', lemmaSet)).toBeNull()
 })

 it('does not use pronouns or articles as compound parts', () => {
   const lemmaSet = new Set([
     'er',
     'ei',
     'ein',
     'sie',
     'es',
     'der',
     'die',
     'das',
     'ich',
     'du',
     'es',
   ])
   for (const head of [
     'kritiker',
     'ordner',
     'forscher',
     'raucher',
     'einkaufen',
     'einkommen',
     'einreise',
     'einsehen',
     'eisenbahn',
   ]) {
     const parts = findCompoundParts(head, lemmaSet)
     if (parts) {
       for (const part of parts) {
         expect(part.length).toBeGreaterThanOrEqual(3)
         expect(BANK_PATH_BLOCKED_PARTS).not.toContain(part)
       }
     }
   }
   expect(findCompoundParts('kritiker', lemmaSet)).toBeNull()
   expect(findCompoundParts('einkommen', lemmaSet)).toBeNull()
 })

 it('enforces a minimum part length of 3', () => {
   expect(BANK_PATH_MIN_PART_LENGTH).toBe(3)
   const lemmaSet = new Set(['ei', 'er', 'es', 'um'])
   expect(findCompoundParts('eier', lemmaSet)).toBeNull()
   expect(findCompoundParts('esel', lemmaSet)).toBeNull()
 })

 it('records aliasKeys for duplicate heads across categories', () => {
   const categories = [
     cat('a', [{ german: 'der Ball', zh: '球' }]),
     cat('b', [{ german: 'die BALL', zh: '球2' }]),
     cat('c', [{ german: 'Ball', zh: '球3' }]),
     cat('d', [{ german: 'der Ball', zh: '球4' }]),
   ]
   const ordered = buildBankPathOrder(categories)
   expect(ordered).toHaveLength(1)
   expect(ordered[0].key).toBe(bankLearnedKey('a', 'der Ball'))
   expect(ordered[0].aliasKeys).toEqual([
     bankLearnedKey('a', 'der Ball'),
     bankLearnedKey('b', 'die BALL'),
     bankLearnedKey('c', 'Ball'),
      bankLearnedKey('d', 'der Ball'),
   ])
 })

 it('rejects stem-only or prefix-like splits that do not derive meaning', () => {
   const lemmaSet = new Set([
    'bei',
    'spiel',
    'denken',
    'mal',
    'dia',
    'gramm',
    'sehen',
    'sucht',
    'geben',
    'rauchen',
    'mit',
    'tag',
  ])
  expect(findCompoundParts('beispiel', lemmaSet)).toBeNull()
  expect(findCompoundParts('denkmal', lemmaSet)).toBeNull()
  expect(findCompoundParts('diagramm', lemmaSet)).toBeNull()
  expect(findCompoundParts('sehnsucht', lemmaSet)).toBeNull()
  expect(findCompoundParts('gebrauchen', lemmaSet)).toBeNull()
  expect(findCompoundParts('mittag', lemmaSet)).toBeNull()
  expect(BANK_PATH_PREFIX_LIKE_PARTS).toContain('dia')
  expect(BANK_PATH_BLOCKED_PARTS).toContain('bei')
  expect(BANK_PATH_BLOCKED_PARTS).toContain('mit')
 })

 it('does not delay Beispiel, Denkmal, Diagramm, Sehnsucht, gebrauchen or Mittag', () => {
   const categories = [
     cat('a', [
       { german: 'das Beispiel', zh: '例子' },
       { german: 'das Denkmal', zh: '纪念碑' },
       { german: 'das Diagramm', zh: '图表' },
       { german: 'die Sehnsucht', zh: '渴望' },
       { german: 'gebrauchen', zh: '使用' },
       { german: 'der Mittag', zh: '中午' },
       { german: 'bei', zh: '在…旁' },
       { german: 'das Spiel', zh: '游戏' },
       { german: 'denken', zh: '想' },
       { german: 'das Mal', zh: '次' },
       { german: 'das Dia', zh: '幻灯片' },
       { german: 'das Gramm', zh: '克' },
       { german: 'sehen', zh: '看见' },
       { german: 'die Sucht', zh: '瘾' },
       { german: 'geben', zh: '给' },
       { german: 'rauchen', zh: '抽烟' },
       { german: 'mit', zh: '和' },
       { german: 'der Tag', zh: '天' },
     ]),
   ]
   const order = heads(categories)
   expect(order.indexOf('beispiel')).toBe(0)
   expect(order.indexOf('denkmal')).toBe(1)
   expect(order.indexOf('diagramm')).toBe(2)
   expect(order.indexOf('sehnsucht')).toBe(3)
   expect(order.indexOf('gebrauchen')).toBe(4)
   expect(order.indexOf('mittag')).toBe(5)
 })

 it('still accepts real noun compounds after tightening', () => {
   const lemmaSet = new Set([
     'eis',
     'kaffee',
     'kind',
     'garten',
     'wohnen',
     'zimmer',
     'kühl',
     'schrank',
     'waschen',
     'maschine',
     'bahn',
     'hof',
   ])
   expect(findCompoundParts('eiskaffee', lemmaSet)).toEqual(['eis', 'kaffee'])
   expect(findCompoundParts('kindergarten', lemmaSet)).toEqual([
     'kind',
     'garten',
   ])
   expect(findCompoundParts('wohnzimmer', lemmaSet)).toEqual(['wohn', 'zimmer'])
   expect(findCompoundParts('kühlschrank', lemmaSet)).toEqual([
     'kühl',
     'schrank',
   ])
   expect(findCompoundParts('waschmaschine', lemmaSet)).toEqual([
     'wasch',
     'maschine',
   ])
   expect(findCompoundParts('bahnhof', lemmaSet)).toEqual(['bahn', 'hof'])
 })

 it('does not delay letter-coincidence splits (einsteigen, reisende, nachteilig, romantisch)', () => {
   const categories = [
     cat('a', [
       { german: 'einsteigen', zh: '上车' },
       { german: 'der Reisende', zh: '旅行者' },
       { german: 'nachteilig', zh: '不利的' },
       { german: 'romantisch', zh: '浪漫的' },
       { german: 'einst', zh: '昔日' },
       { german: 'eigen', zh: '自己的' },
       { german: 'der Reis', zh: '米' },
       { german: 'das Ende', zh: '结束' },
       { german: 'die Nacht', zh: '夜晚' },
       { german: 'eilig', zh: '急迫的' },
       { german: 'der Roman', zh: '小说' },
       { german: 'der Tisch', zh: '桌子' },
     ]),
   ]
   const order = heads(categories)
   expect(order.indexOf('einsteigen')).toBe(0)
   expect(order.indexOf('reisende')).toBe(1)
   expect(order.indexOf('nachteilig')).toBe(2)
   expect(order.indexOf('romantisch')).toBe(3)
   expect(BANK_PATH_COMPOUND_FALSE_POSITIVES).toContain('einsteigen')
   expect(BANK_PATH_COMPOUND_FALSE_POSITIVES).toContain('reisende')
   expect(BANK_PATH_COMPOUND_FALSE_POSITIVES).toContain('nachteilig')
   expect(BANK_PATH_COMPOUND_FALSE_POSITIVES).toContain('romantisch')
 })

 it('does not delay zeitspanne, darsteller, auslandseinsatz or wanderweg', () => {
   const categories = [
     cat('a', [
       { german: 'die Zeitspanne', zh: '时间段' },
       { german: 'der Darsteller', zh: '演员' },
       { german: 'der Auslandseinsatz', zh: '海外服役' },
       { german: 'der Wanderweg', zh: '徒步道' },
       { german: 'die Zeit', zh: '时间' },
       { german: 'die Panne', zh: '故障' },
       { german: 'dar', zh: '代副词成分' },
       { german: 'der Teller', zh: '盘子' },
       { german: 'das Ausland', zh: '外国' },
       { german: 'sein', zh: '他的' },
       { german: 'der Satz', zh: '句子' },
       { german: 'die Wand', zh: '墙' },
       { german: 'der Weg', zh: '路' },
     ]),
   ]
   const order = heads(categories)
   expect(order.indexOf('zeitspanne')).toBe(0)
   expect(order.indexOf('darsteller')).toBe(1)
   expect(order.indexOf('auslandseinsatz')).toBe(2)
   expect(order.indexOf('wanderweg')).toBe(3)
   expect(BANK_PATH_COMPOUND_FALSE_POSITIVES).toContain('zeitspanne')
   expect(BANK_PATH_COMPOUND_FALSE_POSITIVES).toContain('darsteller')
   expect(BANK_PATH_COMPOUND_FALSE_POSITIVES).toContain('auslandseinsatz')
   expect(BANK_PATH_COMPOUND_FALSE_POSITIVES).toContain('wanderweg')
 })

 it('rejects -bar/-haft/-weise suffix coincidences', () => {
   const lemmaSet = new Set([
     'schein',
     'bar',
     'dank',
     'dauer',
     'haft',
     'ernst',
     'normal',
     'weise',
     'mangel',
     'vorteil',
   ])
   expect(findCompoundParts('scheinbar', lemmaSet)).toBeNull()
   expect(findCompoundParts('dankbar', lemmaSet)).toBeNull()
   expect(findCompoundParts('dauerhaft', lemmaSet)).toBeNull()
   expect(findCompoundParts('ernsthaft', lemmaSet)).toBeNull()
   expect(findCompoundParts('mangelhaft', lemmaSet)).toBeNull()
   expect(findCompoundParts('vorteilhaft', lemmaSet)).toBeNull()
   expect(findCompoundParts('normalerweise', lemmaSet)).toBeNull()
   expect(BANK_PATH_BLOCKED_PARTS).toContain('bar')
   expect(BANK_PATH_BLOCKED_PARTS).toContain('haft')
   expect(BANK_PATH_BLOCKED_PARTS).toContain('weise')
 })

 it('still places Briefkasten, Sonnenbrille, Handschuh and Schreibtisch after their parts', () => {
   const categories = [
     cat('a', [
       { german: 'der Briefkasten', zh: '信箱' },
       { german: 'die Sonnenbrille', zh: '太阳镜' },
       { german: 'der Handschuh', zh: '手套' },
       { german: 'der Schreibtisch', zh: '办公桌' },
       { german: 'der Brief', zh: '信' },
       { german: 'der Kasten', zh: '箱' },
       { german: 'die Sonne', zh: '太阳' },
       { german: 'die Brille', zh: '眼镜' },
       { german: 'die Hand', zh: '手' },
       { german: 'der Schuh', zh: '鞋' },
       { german: 'schreiben', zh: '写' },
       { german: 'der Tisch', zh: '桌子' },
     ]),
   ]
   const order = heads(categories)
   expect(order.indexOf('brief')).toBeLessThan(order.indexOf('briefkasten'))
   expect(order.indexOf('kasten')).toBeLessThan(order.indexOf('briefkasten'))
   expect(order.indexOf('sonne')).toBeLessThan(order.indexOf('sonnenbrille'))
   expect(order.indexOf('brille')).toBeLessThan(order.indexOf('sonnenbrille'))
   expect(order.indexOf('hand')).toBeLessThan(order.indexOf('handschuh'))
   expect(order.indexOf('schuh')).toBeLessThan(order.indexOf('handschuh'))
   expect(order.indexOf('schreiben')).toBeLessThan(order.indexOf('schreibtisch'))
   expect(order.indexOf('tisch')).toBeLessThan(order.indexOf('schreibtisch'))
 })

 it('records aliasKeys for a single word', () => {
   const categories = [cat('a', [{ german: 'der Apfel', zh: '苹果' }])]
   const ordered = buildBankPathOrder(categories)
   expect(ordered[0].aliasKeys).toEqual([bankLearnedKey('a', 'der Apfel')])
 })

 it('does not treat particle prefixes (auf/aus/durch/dar) as compound parts', () => {
   const lemmaSet = new Set([
     'auf',
     'aus',
     'durch',
     'dar',
     'stehen',
     'gehen',
     'stellen',
     'richtig',
     'gelassen',
     'weit',
     'zug',
     'satz',
   ])
   expect(BANK_PATH_BLOCKED_PARTS).toContain('auf')
   expect(BANK_PATH_BLOCKED_PARTS).toContain('aus')
   expect(BANK_PATH_BLOCKED_PARTS).toContain('durch')
   expect(BANK_PATH_BLOCKED_PARTS).toContain('dar')
   expect(findCompoundParts('aufstehen', lemmaSet)).toBeNull()
   expect(findCompoundParts('ausgehen', lemmaSet)).toBeNull()
   expect(findCompoundParts('darstellen', lemmaSet)).toBeNull()
   expect(findCompoundParts('aufrichtig', lemmaSet)).toBeNull()
   expect(findCompoundParts('ausgelassen', lemmaSet)).toBeNull()
   expect(findCompoundParts('durchaus', lemmaSet)).toBeNull()
   expect(findCompoundParts('weitaus', lemmaSet)).toBeNull()
   expect(findCompoundParts('aufzug', lemmaSet)).toBeNull()
   expect(findCompoundParts('aufsatz', lemmaSet)).toBeNull()
 })

 it('does not delay separable-prefix verbs and particle splits', () => {
   const categories = [
     cat('a', [
       { german: 'aufstehen', zh: '起床' },
       { german: 'ausgehen', zh: '外出' },
       { german: 'darstellen', zh: '描述' },
       { german: 'aufrichtig', zh: '正直的' },
       { german: 'ausgelassen', zh: '欢天喜地的' },
       { german: 'durchaus', zh: '完全可以' },
       { german: 'weitaus', zh: '远为' },
       { german: 'der Aufzug', zh: '电梯' },
       { german: 'der Aufsatz', zh: '作文' },
       { german: 'die Hochzeit', zh: '婚礼' },
       { german: 'großzügig', zh: '慷慨的' },
       { german: 'das Wahrzeichen', zh: '地标' },
       { german: 'auf', zh: '小品词' },
       { german: 'aus', zh: '小品词' },
       { german: 'durch', zh: '穿过' },
       { german: 'dar', zh: '代副词成分' },
       { german: 'stehen', zh: '站' },
       { german: 'gehen', zh: '走' },
       { german: 'stellen', zh: '放' },
       { german: 'richtig', zh: '对的' },
       { german: 'gelassen', zh: '从容的' },
       { german: 'weit', zh: '宽远的' },
       { german: 'der Zug', zh: '火车' },
       { german: 'der Satz', zh: '句子' },
       { german: 'hoch', zh: '高的' },
       { german: 'die Zeit', zh: '时间' },
       { german: 'groß', zh: '大的' },
       { german: 'zügig', zh: '顺畅快速的' },
       { german: 'wahr', zh: '真实的' },
       { german: 'das Zeichen', zh: '标志' },
     ]),
   ]
   const order = heads(categories)
   // None of these may be pushed behind their base position (index 0-11).
   expect(order.indexOf('aufstehen')).toBe(0)
   expect(order.indexOf('ausgehen')).toBe(1)
   expect(order.indexOf('darstellen')).toBe(2)
   expect(order.indexOf('aufrichtig')).toBe(3)
   expect(order.indexOf('ausgelassen')).toBe(4)
   expect(order.indexOf('durchaus')).toBe(5)
   expect(order.indexOf('weitaus')).toBe(6)
   expect(order.indexOf('aufzug')).toBe(7)
   expect(order.indexOf('aufsatz')).toBe(8)
   expect(order.indexOf('hochzeit')).toBe(9)
   expect(order.indexOf('großzügig')).toBe(10)
   expect(order.indexOf('wahrzeichen')).toBe(11)
   expect(BANK_PATH_COMPOUND_FALSE_POSITIVES).toContain('hochzeit')
   expect(BANK_PATH_COMPOUND_FALSE_POSITIVES).toContain('großzügig')
   expect(BANK_PATH_COMPOUND_FALSE_POSITIVES).toContain('wahrzeichen')
 })

 it('still places Einkaufstasche and Arbeitsplatz after their parts', () => {
   const categories = [
     cat('a', [
       { german: 'die Einkaufstasche', zh: '购物袋' },
       { german: 'der Arbeitsplatz', zh: '工作岗位' },
       { german: 'der Einkauf', zh: '采购' },
       { german: 'die Tasche', zh: '包' },
       { german: 'die Arbeit', zh: '工作' },
       { german: 'der Platz', zh: '位置' },
     ]),
   ]
   const order = heads(categories)
   expect(order.indexOf('einkauf')).toBeLessThan(order.indexOf('einkaufstasche'))
   expect(order.indexOf('tasche')).toBeLessThan(order.indexOf('einkaufstasche'))
   expect(order.indexOf('arbeit')).toBeLessThan(order.indexOf('arbeitsplatz'))
   expect(order.indexOf('platz')).toBeLessThan(order.indexOf('arbeitsplatz'))
 })

 it('ignores pronoun and short tokens in phrases', () => {
   const categories = [
     cat('a', [
       { german: 'Ich habe ein Buch', zh: '我有一本书' },
       { german: 'das Buch', zh: '书' },
     ]),
   ]
   const order = heads(categories)
   expect(order.indexOf('buch')).toBeLessThan(order.indexOf('ich habe ein buch'))
 })
})

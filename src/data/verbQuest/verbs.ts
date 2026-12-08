// Ported from deutschverb_quest demo — do not invent forms.
export const VERBS = [
    {
        infinitive: 'kommen',
        stem: 'komm',
        meaning: '来',
        ruleType: 'regular',
        tag: '主干规则',
        tagColor: '#e5f8d6',
        tagText: '#46a302',
        examples: {
            ich: ['Ich komme aus China.', '我来自中国。'],
            du: ['Woher kommst du?', '你来自哪里？'],
            er: ['Er kommt heute Abend.', '他今晚过来。'],
            ihr: ['Kommt ihr mit?', '你们一起来吗？'],
            wir: ['Wir kommen sofort.', '我们马上就来。']
        }
    },
    {
        infinitive: 'machen',
        stem: 'mach',
        meaning: '做 (含a但规则!)',
        ruleType: 'regular-a',
        tag: '含a规则陷阱',
        tagColor: '#e5f8d6',
        tagText: '#46a302',
        examples: {
            ich: ['Ich mache Sport.', '我做运动。'],
            du: ['Was machst du gerade?', '你正在做什么？'],
            er: ['Sie macht ihre Hausaufgaben.', '她在做家庭作业。'],
            ihr: ['Ihr macht das super!', '你们做得太棒了！'],
            wir: ['Wir machen eine Pause.', '我们休息一下。']
        }
    },
    {
        infinitive: 'arbeiten',
        stem: 'arbeit',
        meaning: '工作',
        ruleType: 'add-e',
        tag: '加e润滑',
        tagColor: '#fff3d6',
        tagText: '#cc7800',
        examples: {
            ich: ['Ich arbeite in Berlin.', '我在柏林工作。'],
            du: ['Du arbeitest sehr fleißig.', '你工作非常勤奋。'],
            er: ['Er arbeitet bei Siemens.', '他在西门子公司工作。'],
            ihr: ['Arbeitet ihr am Wochenende?', '你们周末工作吗？'],
            wir: ['Wir arbeiten zusammen.', '我们一起工作。']
        }
    },
    {
        infinitive: 'öffnen',
        stem: 'öffn',
        meaning: '打开',
        ruleType: 'add-e',
        tag: '辅音群加e',
        tagColor: '#fff3d6',
        tagText: '#cc7800',
        examples: {
            ich: ['Ich öffne das Fenster.', '我打开窗户。'],
            du: ['Warum öffnest du die Tür?', '你为什么开门？'],
            er: ['Der Laden öffnet um 9 Uhr.', '商店九点开门。'],
            ihr: ['Öffnet ihr bitte eure Bücher!', '请你们打开书！'],
            wir: ['Wir öffnen das Geschenk.', '我们打开礼物。']
        }
    },
    {
        infinitive: 'heißen',
        stem: 'heiß',
        meaning: '叫做',
        ruleType: 'drop-s',
        tag: '有s省s',
        tagColor: '#ffe2e2',
        tagText: '#d33131',
        examples: {
            ich: ['Ich heiße Li Ming.', '我叫李明。'],
            du: ['Wie heißt du?', '你叫什么名字？'],
            er: ['Er heißt Thomas.', '他叫托马斯。'],
            ihr: ['Wie heißt ihr?', '你们叫什么名字？'],
            wir: ['Wie heißen Sie?', '您贵姓？']
        }
    },
    {
        infinitive: 'fahren',
        stem: 'fahr',
        meaning: '乘车 / 驾驶',
        ruleType: 'umlaut-a',
        tag: '二三单a→ä',
        tagColor: '#f6e8ff',
        tagText: '#a55eea',
        examples: {
            ich: ['Ich fahre nach Hannover.', '我坐车去汉诺威。'],
            du: ['Fährst du mit dem Bus?', '你坐公交车去吗？'],
            er: ['Der Zug fährt nach Hannover.', '这趟火车开往汉诺威。'],
            ihr: ['Fahrt ihr in den Urlaub?', '你们去度假吗？'],
            wir: ['Wir fahren ans Meer.', '我们开车去海边。']
        }
    },
    {
        infinitive: 'schlafen',
        stem: 'schlaf',
        meaning: '睡觉',
        ruleType: 'umlaut-a',
        tag: '二三单a→ä',
        tagColor: '#f6e8ff',
        tagText: '#a55eea',
        examples: {
            ich: ['Ich schlafe acht Stunden.', '我睡八个小时。'],
            du: ['Schläfst du schon?', '你已经睡了吗？'],
            er: ['Das Baby schläft ruhig.', '宝宝睡得很安稳。'],
            ihr: ['Schlaft ihr gut?', '你们睡得好吗？'],
            wir: ['Wir schlafen am Sonntag lange.', '我们周日睡懒觉。']
        }
    },
    {
        infinitive: 'sein',
        stem: 'sein',
        meaning: '是 (特殊高频词)',
        ruleType: 'sein',
        tag: '特殊肌肉记忆',
        tagColor: '#ddf4ff',
        tagText: '#148bc2',
        forms: {
            ich: 'bin',
            du: 'bist',
            er: 'ist',
            ihr: 'seid',
            wir: 'sind'
        },
        examples: {
            ich: ['Ich bin Student.', '我是大学生。'],
            du: ['Du bist sehr nett!', '你人真好！'],
            er: ['Das ist mein Freund.', '这是我的朋友。'],
            ihr: ['Seid ihr bereit?', '你们准备好了吗？'],
            wir: ['Wir sind aus China.', '我们来自中国。']
        }
    }
];

/* ==================== 4. 游戏玩家状态与成就定义 ==================== */
const RANKS = [
    { minXp: 0, title: '语法萌新' },
    { minXp: 60, title: '音韵学徒' },
    { minXp: 150, title: '变音猎手' },
    { minXp: 280, title: '德语变位大师' }
];

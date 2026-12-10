// Ported from deutschverb_quest demo — do not invent forms.
export const LEVELS = [
    {
        id: 1,
        name: 'Level 1 · 主干公式',
        tag: '入门热身',
        color: '#58cc02',
        bg: '#e5f8d6',
        desc: '掌握 e - st - t - en 基础节奏',
        questions: [
            {
                tag: '主干公式 · ich',
                sentence: 'Ich ___ aus Shanghai. (kommen)',
                hint: '我来自上海。',
                options: ['komme', 'kommst', 'kommt', 'kommen'],
                answer: 'komme',
                explain: '第一人称单数 ich，词干 komm + e → komme！'
            },
            {
                tag: '主干公式 · du',
                sentence: 'Woher ___ du? (kommen)',
                hint: '你来自哪里？',
                options: ['kommst', 'komme', 'kommt', 'kommen'],
                answer: 'kommst',
                explain: '第二人称单数 du，记住口诀“e - st - t - en”，词干加 -st！'
            },
            {
                tag: '主干公式 · 尊称 Sie',
                sentence: 'Woher ___ Sie? (kommen)',
                hint: '您来自哪里？',
                options: ['kommen', 'kommt', 'kommst', 'komme'],
                answer: 'kommen',
                explain: '大写 Sie（尊称您）永远直接用动词原形 -en，不需要变位！'
            },
            {
                tag: '主干公式 · ihr',
                sentence: 'Was ___ ihr heute Abend? (machen)',
                hint: '你们今晚做什么？',
                options: ['macht', 'mächst', 'machen', 'machst'],
                answer: 'macht',
                explain: 'ihr（你们）和第三人称单数一样，词干直接加 -t！而且 machen 不变音哦。'
            },
            {
                tag: '含 a 规则陷阱',
                sentence: 'Er ___ jeden Tag Sport. (machen)',
                hint: '他每天都做运动。',
                options: ['macht', 'mächt', 'machst', 'machet'],
                answer: 'macht',
                explain: '警惕陷阱！machen 虽然带 a，但它是规则动词，直接加 -t 变成 macht。'
            }
        ]
    },
    {
        id: 2,
        name: 'Level 2 · 语音润滑与吞s',
        tag: '音韵进阶',
        color: '#cc7800',
        bg: '#fff3d6',
        desc: '攻克“加 e 防撞车”与“有 s 省 s”',
        questions: [
            {
                tag: '念不出就加 e',
                sentence: 'Er ___ bei einer IT-Firma. (arbeiten)',
                hint: '他在一家IT公司工作。',
                options: ['arbeitet', 'arbeitt', 'arbeitst', 'arbeiten'],
                answer: 'arbeitet',
                explain: '词干 arbeit- 以 t 结尾，直接加 -t 会撞车读不出，必须塞个 e 润滑成 arbeitet！'
            },
            {
                tag: '有 s 音就省 s',
                sentence: 'Wie ___ du? (heißen)',
                hint: '你叫什么名字？',
                options: ['heißt', 'heißst', 'heiße', 'heißet'],
                answer: 'heißt',
                explain: 'ß 本身就发 /s/ 音，du 变位时吞掉词尾的 s，只加 -t，写成 heißt！'
            },
            {
                tag: '辅音群加 e',
                sentence: 'Warum ___ du das Fenster nicht? (öffnen)',
                hint: '你为什么不开窗户？',
                options: ['öffnest', 'öffnst', 'öffnet', 'öffne'],
                answer: 'öffnest',
                explain: '词干 öffn- 末尾是辅音群 fn，直接加 -st 舌头打结，加个 e 润滑成 öffnest！'
            },
            {
                tag: '念不出就加 e · ihr',
                sentence: '___ ihr am Samstag? (arbeiten)',
                hint: '你们周六工作吗？',
                options: ['Arbeitet', 'Arbeitt', 'Arbeitest', 'Arbeiten'],
                answer: 'Arbeitet',
                explain: '词干以 -t 结尾时，du / er / ihr 三个位置都要加 e 润滑，所以 ihr 也是 arbeitet！'
            },
            {
                tag: '有 s 音就省 s · z结尾',
                sentence: 'Du ___ oft im Café. (sitzen)',
                hint: '你经常坐在咖啡馆里。(提示：词干 sitz-)',
                options: ['sitzt', 'sitzst', 'sitzet', 'sitze'],
                answer: 'sitzt',
                explain: '词干 sitz- 以 z（发 /ts/ 音，含 s 音）结尾，du 变位吞掉 s 只加 -t → sitzt！'
            }
        ]
    },
    {
        id: 3,
        name: 'Level 3 · 二三单变音陷阱',
        tag: '核心考点',
        color: '#a55eea',
        bg: '#f6e8ff',
        desc: '精准狙击 du 与单三的 a → ä 变音',
        questions: [
            {
                tag: '二三单变音 · 单三',
                sentence: 'Der Zug ___ nach Hannover. (fahren)',
                hint: '这趟火车开往汉诺威。',
                options: ['fährt', 'fahrt', 'fährst', 'fahren'],
                answer: 'fährt',
                explain: 'Der Zug 是第三人称单数，fahren 触发 a → ä 变音，词尾加 -t → fährt！'
            },
            {
                tag: '变音安全区 · ich',
                sentence: 'Ich ___ morgen nach München. (fahren)',
                hint: '我明天坐车去慕尼黑。',
                options: ['fahre', 'fähre', 'fährt', 'fahrst'],
                answer: 'fahre',
                explain: '记住“两不变，二三变”！第一人称 ich 绝对不变音，老实写成 fahre。'
            },
            {
                tag: '二三单变音 · du',
                sentence: '___ du am Wochenende lange? (schlafen)',
                hint: '你周末睡懒觉吗？',
                options: ['Schläfst', 'Schlafst', 'Schläft', 'Schlafe'],
                answer: 'Schläfst',
                explain: 'schlafen 是变音动词，第二人称 du 触发 a → ä，加 -st → Schläfst！'
            },
            {
                tag: '变音安全区 · ihr',
                sentence: '___ ihr mit dem Auto? (fahren)',
                hint: '你们开车去吗？',
                options: ['Fahrt', 'Fährt', 'Fährst', 'Fahren'],
                answer: 'Fahrt',
                explain: '高频易错点！ihr（你们）是第二人称复数，不属于“二三单”，不变音，所以是 Fahrt！'
            },
            {
                tag: '真假变音大对决',
                sentence: 'Mein Bruder ___ schon. (schlafen)',
                hint: '我哥哥/弟弟已经睡了。',
                options: ['schläft', 'schlaft', 'schläfst', 'schlafen'],
                answer: 'schläft',
                explain: 'Mein Bruder 是第三人称单数（er），触发 a → ä 变音，词尾加 -t → schläft！'
            }
        ]
    },
    {
        id: 4,
        name: 'Level 4 · sein 与综合混战',
        tag: '终极试炼',
        color: '#148bc2',
        bg: '#ddf4ff',
        desc: 'sein 肌肉记忆 + 全规则大乱斗',
        questions: [
            {
                tag: 'sein 肌肉记忆 · ihr',
                sentence: 'Hallo Kinder, ___ ihr bereit? (sein)',
                hint: '嗨孩子们，你们准备好了吗？',
                options: ['seid', 'sind', 'bist', 'ist'],
                answer: 'seid',
                explain: 'sein 的特殊变位：ihr 对应 seid（注意结尾是 d 不是 t）！'
            },
            {
                tag: 'sein 肌肉记忆 · du',
                sentence: 'Du ___ mein bester Freund. (sein)',
                hint: '你是我最好的朋友。',
                options: ['bist', 'bin', 'ist', 'seid'],
                answer: 'bist',
                explain: '条件反射搭配：ich bin, du bist, er ist！'
            },
            {
                tag: '综合混战 · 语音润滑',
                sentence: 'Was ___ das Wort auf Deutsch? (bedeuten)',
                hint: '这个词用德语是什么意思？(词干 bedeut-)',
                options: ['bedeutet', 'bedeutt', 'bedeutst', 'bedeuten'],
                answer: 'bedeutet',
                explain: 'das Wort 是单三，词干 bedeut- 以 t 结尾，加 e 润滑成 bedeutet！'
            },
            {
                tag: '综合混战 · 吞 s 规则',
                sentence: 'Wie ___ Sie bitte? (heißen)',
                hint: '请问您贵姓？',
                options: ['heißen', 'heißt', 'heiße', 'heißst'],
                answer: 'heißen',
                explain: '看清主语是大写 Sie（尊称您），直接用原形 heißen，不要误选 heißt 哦！'
            },
            {
                tag: '综合混战 · 二三单变音',
                sentence: 'Meine Mutter ___ sehr gut Auto. (fahren)',
                hint: '我妈妈开车开得非常好。',
                options: ['fährt', 'fahrt', 'fährst', 'fahre'],
                answer: 'fährt',
                explain: 'Meine Mutter 是第三人称单数（sie），fahren 变音为 fährt！'
            }
        ]
    }
];

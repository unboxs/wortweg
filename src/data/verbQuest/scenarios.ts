// Ported from deutschverb_quest demo — do not invent forms.
export const SCENARIOS = {
    sie_office: {
        id: 'sie_office',
        title: '🎩 场景 A：语言班报名登记处 (Sie 尊称)',
        desc: '与工作人员礼貌沟通，完成姓名、职业与电话登记',
        npcAvatar: '👩‍💼',
        npcName: 'Frau Müller (教务老师)',
        steps: [
            {
                npcDe: 'Guten Tag! Willkommen an der Sprachschule. Wie heißen Sie?',
                npcCn: '您好！欢迎来到语言学校。请问您贵姓？',
                prompt: '请选择礼貌且变位正确的回答：',
                options: [
                    { text: 'Ich heiße Chen Wei.', correct: true, explain: '第一人称 ich 搭配 heiße（词干 heiß + e）。' },
                    { text: 'Ich heißt Chen Wei.', correct: false, explain: 'heißt 是 du 或 er/sie/es 的变位，ich 必须加 -e！' },
                    { text: 'Wie heißt du?', correct: false, explain: '官方登记场合对方用 Sie 问你，不能直接用 du 顶回去哦。' }
                ]
            },
            {
                npcDe: 'Danke, Herr Chen. Und was sind Sie von Beruf?',
                npcCn: '谢谢您，陈先生。请问您从事什么职业？',
                prompt: '请正确回答你的职业（警惕居住地句型混淆）：',
                options: [
                    { text: 'Ich bin Ingenieur von Beruf.', correct: true, explain: '回答职业使用 sein 变位：Ich bin [职业] von Beruf！' },
                    { text: 'Ich wohne in Ingenieur.', correct: false, explain: '踩雷啦！Ich wohne in 后面只能接城市地点，不能接职业！' },
                    { text: 'Ich bist Ingenieur.', correct: false, explain: 'bist 是第二人称 du 的专属变位，ich 必须用 bin。' }
                ]
            },
            {
                npcDe: 'Alles klar. Wie ist Ihre Telefonnummer, bitte?',
                npcCn: '明白了。请问您的电话号码是多少？',
                prompt: '请选择正确的物主代词与动词搭配：',
                options: [
                    { text: 'Meine Telefonnummer ist 0152 8899 1122.', correct: true, explain: 'Telefonnummer 是阴性单数，物主代词用 Meine，动词用单三 ist！' },
                    { text: 'Ihre Telefonnummer sind 0152 8899 1122.', correct: false, explain: 'Ihre 是“您的”，回答自己的号码要换成 Meine（我的），且号码是单数用 ist。' },
                    { text: 'Meine Telefonnummer bin 0152 8899 1122.', correct: false, explain: '主语是“我的电话号码”（第三人称单数），不能用第一人称 bin！' }
                ]
            },
            {
                npcDe: 'Perfekt, ich habe alles notiert! Haben Sie noch Fragen?',
                npcCn: '太好了，我都登记好了！您还有什么问题吗？',
                prompt: '你想礼貌询问老师的电话号码，该怎么用 Sie 提问？',
                options: [
                    { text: 'Ja, wie ist Ihre Telefonnummer?', correct: true, explain: '完美！尊称视角下“您的”用大写 Ihre，动词用单三 ist。' },
                    { text: 'Ja, wie ist deine Telefonnummer?', correct: false, explain: '在官方登记处对老师要保持尊称，用 Ihre 而不是 deine 哦。' },
                    { text: 'Ja, wie sind Ihre Telefonnummer?', correct: false, explain: 'Telefonnummer 是单数名词，动词必须用 ist 而不是复数 sind。' }
                ]
            }
        ]
    },
    du_roommate: {
        id: 'du_roommate',
        title: '🤝 场景 B：大学合租房认识新室友 (du 平称)',
        desc: '和同龄新室友破冰聊天，避开“Wo wohnen du”语法陷阱',
        npcAvatar: '🧑‍🎓',
        npcName: 'Lukas (德国室友)',
        steps: [
            {
                npcDe: 'Hi! Ich bin Lukas, dein neuer Mitbewohner. Wie heißt du?',
                npcCn: '嗨！我是卢卡斯，你的新室友。你叫什么名字？',
                prompt: '向室友介绍自己并反问他的职业：',
                options: [
                    { text: 'Hallo Lukas! Ich bin Anna. Was bist du von Beruf?', correct: true, explain: '太棒了！同学之间用 du，所以询问职业用 Was bist du von Beruf?' },
                    { text: 'Hallo Lukas! Ich bin Anna. Was sind du von Beruf?', correct: false, explain: 'du 不能搭配 sind！sein 对应 du 的变位是 bist。' },
                    { text: 'Hallo Lukas! Ich heiße Anna. Wo wohnen du?', correct: false, explain: '抓住原稿笔误！du 对应的变位必须是 wohnst，不是 wohnen！' }
                ]
            },
            {
                npcDe: 'Ich bin Student, ich studiere Informatik. Und was machst du?',
                npcCn: '我是大学生，学计算机的。你呢？',
                prompt: '回答你在柏林工作，并询问他原本住在哪里：',
                options: [
                    { text: 'Ich arbeite als Lehrerin. Wo wohnst du eigentlich?', correct: true, explain: '完全正确！词干 wohn + st → Wo wohnst du?' },
                    { text: 'Ich arbeitet als Lehrerin. Wo wohnen du?', correct: false, explain: '两处错误：ich 词尾加 -e（arbeite），du 词尾加 -st（wohnst）！' },
                    { text: 'Ich wohne als Lehrerin. Wo wohnst du?', correct: false, explain: 'wohnen 表示“居住”，表示“作为……工作”要用 arbeiten als！' }
                ]
            },
            {
                npcDe: 'Ich wohne jetzt hier in der WG, aber meine Heimatstadt ist Hamburg. Wie ist deine Adresse genau für die Post?',
                npcCn: '我现在就住这间合租房，不过我老家是汉堡。为了收快递，你的具体地址怎么写？',
                prompt: '告诉室友你的具体街道地址：',
                options: [
                    { text: 'Meine Adresse ist Schillerstraße 8.', correct: true, explain: '标准地道！Meine Adresse + ist + 街道门牌号。' },
                    { text: 'Deine Adresse ist Schillerstraße 8.', correct: false, explain: 'Deine 是“你的”，说自己的地址要用 Meine（我的）！' },
                    { text: 'Ich bin Schillerstraße 8.', correct: false, explain: '不能说“我是席勒大街8号”哦，要用 Meine Adresse ist...' }
                ]
            }
        ]
    }
};

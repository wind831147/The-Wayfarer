import type { ActDef, Fence, Flags, PictureDef, Point, Step, Thing } from '../../acts/index.ts'
import type { Pt } from '../../maps/index.ts'
import { opening, signature } from '../keepsakes.ts'
import { flag, float, go, goal, KEEP, said, say, sound, wait, when } from './write.ts'

/**
 * 1-9、1-10 與章末。最後一個在家的晚上。對白照規格 04-night.md 逐字；規格沒寫而補的，後面註明「補」。
 */

const [act, yu, mom, bo, cheng, dou] = [null, 'yu', 'mom', 'bo', 'cheng', 'dou'].map(said)
const BRIDGE = (text: string): Fence => ({ zone: [[73, 36], [5, 11]], who: 'yu', text })
const SHOES: Thing = { id: 'shoes', kind: 'new-shoes', at: [42, 8] }
const UMBRELLA: Thing = { id: 'umbrella', kind: 'umbrella', at: [44, 8] }

/* ------------------------------------------------ 1-9　水缸 */

const supper: ActDef = {
  id: 'c1-09', title: '水缸', map: 'wuling-town', tone: 'night',
  hero: { who: 'yu', at: [22, 16], face: 'n', look: 'yuBare' },
  cast: [{ who: 'bo', at: [32, 10], face: 'w', look: 'boLamp', lamp: true }, { who: 'mom', at: [43, 8], face: 's', away: true }],
  things: [{ ...SHOES, hidden: true }],
  steps: [
    goal('回家'),
    { do: 'fence', fences: [{ zone: [[19, 18], [10, 3]], who: 'yu', text: '……先回家。' }] }, // 補
    { do: 'points', need: [], until: [[26, 8], [8, 6]], points: [] },
    goal(''),
    go('yu', [[30, 10]], { wait: true, face: 'e' }),
    { do: 'camera', view: { look: [31, 10], dist: 19, seconds: 1.2 } },
    say('c1-09-a', bo('阿歸。甕裡還有一封——'), act('（阿歸已經兩手捧著信，遞到他面前。）'), yu('對不起。我早上就想說。', '認真'), bo('……沒事。')),
    { do: 'press', label: '並排對落款' },
    sound('paper'), { do: 'picture', picture: signature },
    say('c1-09-b',
      yu('這是我爹畫的。', '認真'), act('（程伯把兩張紙湊到燈籠前，看了很久。）'), bo('……原來是恩人的孩子。'),
      bo('官府寫的，是十二那天。恩人……走得早。'), bo('要是晚走幾天，那晚家裡就多一個能打的。')),
    { do: 'press', label: '翻回開頭' },
    sound('paper'), { do: 'picture', picture: opening },
    say('c1-09-c',
      yu('……這是寫給我娘的。怎麼會在甕裡？', '認真'), bo('恩人放下的。我想……他是記得我們家，替他添過茶。'),
      act('（阿歸說得很小聲。）'), yu('大概是沒來得及寄。', '認真'), bo('……你收著。要不要拿給她，你自己看。')),
    { do: 'camera', view: { seconds: 1.4 } },
    go('bo', [[27, 12], [22, 13], [22, 19]], { speed: 2, leave: true }),
    { do: 'put', who: 'mom', at: [43, 8], face: 's' }, go('mom', [[41, 9]], { speed: 2.6, face: 's' }), sound('cup'),
    goal('娘端了兩碗飯出來'), // 補
    { do: 'fence', fences: [{ zone: [[20, 8], [6, 8]], who: 'yu', text: '飯要涼了。' }] }, // 補
    { do: 'points', need: ['mom'], points: [{ id: 'mom', who: 'mom', label: '還竹籃', steps: [] }] },
    goal(''),
    go('yu', [[39, 10]], { wait: true, face: 'e' }), { do: 'pose', who: 'mom', pose: 'stand', face: 'w' },
    flag({ got_basket: '' }), sound('cup'),
    { do: 'camera', view: { look: [40, 9], dist: 17, seconds: 1.2 } },
    say('c1-09-d',
      yu('十一只，一只都沒破。'), mom('甕裡少了什麼？'), act('（他一隻手按在懷裡那封信上。）'), yu('……沒什麼。', '認真'),
      act('（母親看著他的手，沒有再問。）'), mom('手伸出來。')),
    { do: 'press', label: '按住擦藥', hold: 2 }, sound('breath'),
    say('c1-09-e',
      mom('鞋做好了，試試。'), yu('舊的還能穿。'), mom('右腳外側磨穿了。採茶不會磨那裡。'), yu('……我走路比較用力。', '認真'), mom('嗯。所以那邊多縫了一層。')),
    { do: 'press', label: '放在門邊' }, { do: 'thing', show: ['shoes'] }, sound('bump'),
    { do: 'choose', ask: '燈快滅了，只夠問一題。', options: [
      { text: '爹是怎麼死的？', steps: [flag({ c1_mother_question: '死' }), say('c1-09-f1', yu('爹是怎麼死的？', '認真'), mom('刀傷，還有火。'), yu('妳在場？', '認真'), mom('我看著他不動的。'))] },
      { text: '爹是做什麼的？', steps: [flag({ c1_mother_question: '事' }), say('c1-09-f2', yu('爹是做什麼的？', '認真'), mom('學功夫的。學會了，就走了。'))] },
      { text: '妳想他嗎？', steps: [flag({ c1_mother_question: '想' }), say('c1-09-f3', yu('妳想他嗎？', '認真'), mom('每年這幾天，都會想起來。'))] },
    ] },
    say('c1-09-g', mom('燈要滅了。睡吧。')),
    { do: 'camera', view: { seconds: 1.2 } },
    go('mom', [[43, 8]], { speed: 2.6, wait: true, face: 'n', leave: true }),
    sound('blow'), { do: 'home', lit: false }, wait(2.2),
  ],
}

const note: PictureDef = {
  id: 'note', title: '字條', image: 'note', must: [0],
  panels: [{ name: '字條', text: '', sheet: { image: 'note', size: [250, 300], ink: [{ text: '娘，我去驛上看馬，幾天就回。\n水缸滿了。', rect: [30, 36, 190, 236], size: 26, line: 1.75 }] } }],
}
/** 三下、兩下的家事。做不做都可以。 */
const CHORES: Point[] = [
  { id: 'wood', at: [49, 7], on: [49, 6, 1.2], label: '劈柴', quiet: true, steps: [
    ...[1, 2, 3].flatMap((): Step[] => [{ do: 'press', label: '劈' }, sound('snap'), wait(0.35)]), flag({ c1_chore_wood: '有' }), float('yu', '一樣長。')] }, // 浮字是補
  { id: 'fence', at: [35, 9], on: [35, 8, 0.9], label: '補籬笆', quiet: true, steps: [
    ...[1, 2].flatMap((): Step[] => [{ do: 'press', label: '扶起來綁好' }, sound('knock'), wait(0.35)]), flag({ c1_chore_fence: '有' }), float('yu', '……綁歪了。')] }, // 浮字是補
]
const GRAVES: Pt[] = [[70, 36], [66, 36], [62, 36], [58, 36], [54, 36], [50, 36], [68, 31], [64, 31], [60, 31], [56, 31], [52, 31]]
const LAMPS: Thing[] = GRAVES.map((at, i) => ({ id: `lamp-${i}`, kind: 'grave-lamp', at }))
const early: Point[] = [
  { id: 'note-early', at: [39, 9], label: '寫字條', again: true, quiet: true, steps: [float('yu', '……還不能寫「水缸滿了」。')] },
]

const borrow = say('c1-09-i', act('（他對著門，說得很小聲。）'), yu('娘，傘借我一下。', '認真'))

const chores: ActDef = {
  id: 'c1-09b', title: '圖和信', map: 'wuling-town', tone: 'night', dark: true,
  hero: { who: 'yu', at: [41, 10], face: 's', look: 'yuBare' }, cast: [],
  things: [...LAMPS, SHOES, { ...UMBRELLA, hidden: true }, { id: 'buckets', kind: 'buckets', at: [46, 9] }, { id: 'dropped', kind: 'pole-down', at: [41, 11], hidden: true }],
  steps: [
    wait(1),
    { do: 'press', label: '第七格：攤開右手' },
    { do: 'pose', who: 'yu', pose: 'guard' }, wait(0.7), { do: 'thing', show: ['dropped'] }, sound('knock'),
    { do: 'pose', who: 'yu', pose: 'stand' }, float('yu', '又掉了。'), wait(1.8), { do: 'thing', hide: ['dropped'] },
    { do: 'choose', ask: '為什麼要走？', options: [
      { text: '我想知道，他是什麼樣的人。', steps: [flag({ c1_why_leave: '人' }), say('c1-09-h1', yu('我想知道，他是什麼樣的人。', '認真'))] },
      { text: '第七格我一直學不會。我要去問見過他的人。', steps: [flag({ c1_why_leave: '招' }), say('c1-09-h2', yu('第七格我一直學不會。我要去問見過他的人。', '認真'))] },
      { text: '我想聽一個人說，我練得不錯。', steps: [flag({ c1_why_leave: '讚' }), say('c1-09-h3', yu('我想聽一個人說，我練得不錯。', '認真'))] },
    ] },
    sound('paper'), float('yu', '給她看，我就走不了了。'), wait(2.4),
    { do: 'fence', fences: [{ zone: [[20, 13], [6, 3]], who: 'yu', text: '水還沒挑。' }] },
    goal('把水缸挑滿'),
    { do: 'points', need: ['pails'], points: [...CHORES, ...early, { id: 'pails', at: [46, 10], on: [46, 9, 0.8], label: '挑起水桶', steps: [{ do: 'thing', hide: ['buckets'] }, { do: 'look', who: 'yu', look: 'yuPails' }, sound('knock')] }] },
    { do: 'fence', fences: [BRIDGE('水還沒挑。')] },
    goal('到井邊打水'), // 補
    { do: 'points', need: [], until: [[20, 14], [6, 4]], points: [] },
    float('yu', '今天石階好暗。'),
    { do: 'points', need: ['well'], points: [{ id: 'well', at: [45, 40], on: [45.5, 38, 1.2], label: '打水', steps: [
      go('yu', [[44, 40]], { wait: true, face: 'e' }),
      { do: 'pose', who: 'yu', pose: 'draw' }, sound('pour'), wait(1.2), sound('pour'), wait(1.4),
      { do: 'look', who: 'yu', look: 'yuPailsFull' }, { do: 'pose', who: 'yu', pose: 'stand' },
      say('c1-09-well', act('（墳前的燈還亮著。水桶裡，晃著一盞。）')), // 補：規格是看得見倒影
    ] }] },
    goal('把水挑回家'), // 補
    { do: 'points', need: [], until: [[37, 19], [6, 8]], points: [] },
    float('yu', '好重。……以前娘挑兩趟。'),
    // 她沒有睡
    { do: 'thing', show: ['umbrella'] },
    { do: 'points', need: ['vat'], points: [{ id: 'vat', at: [46, 10], on: [46, 8, 1.4], label: '倒進水缸', steps: [
      go('yu', [[45, 9]], { wait: true, face: 'e' }),
      { do: 'pose', who: 'yu', pose: 'pour' }, wait(0.8), sound('pour'), wait(0.8), sound('pour'), wait(1.1),
      { do: 'look', who: 'yu', look: 'yuBare' }, { do: 'pose', who: 'yu', pose: 'stand' }, { do: 'thing', show: ['buckets'] }, sound('drip'),
      flag({ c1_chores: '水缸' }),
    ] }] },
    { do: 'fence', fences: [{ zone: [[20, 13], [6, 3]], who: 'yu', text: '還沒寫字條。' }] },
    goal('留一張字條'), // 補
    { do: 'points', need: ['note'], points: [...CHORES.map((p) => ({ ...p, when: { [`c1_chore_${p.id}`]: '' } })),
      { id: 'umbrella-early', at: [44, 9], label: '拿傘', again: true, quiet: true, steps: [float('yu', '先寫字條。')] },
      { id: 'note', at: [39, 9], on: [39.5, 8, 1.3], label: '寫字條', steps: [sound('paper'), { do: 'picture', picture: note }] }] },
    { do: 'fence', fences: [{ zone: [[20, 13], [6, 3]], who: 'yu', text: '……傘。' }] },
    goal(''),
    { do: 'points', need: ['umbrella'], points: [
      { id: 'door', at: [42, 9], label: '進屋', again: true, quiet: true, steps: [float('yu', '再看一次，就走不了了。')] },
      { id: 'umbrella', at: [44, 9], on: [44, 8, 1.4], label: '拿傘', steps: [
        { do: 'pose', who: 'yu', pose: 'stand', face: 'n' }, borrow,
        { do: 'thing', hide: ['umbrella', 'shoes'] }, { do: 'look', who: 'yu', look: 'yuUmb' }, sound('rustle'),
        { do: 'gain', keepsake: 'umbrella' }, { do: 'gain', keepsake: 'shoes' },
      ] },
    ] },
    wait(1.2),
  ],
}

/* ------------------------------------------------ 1-10　先欠著 */

const [KEPT, TOLD]: Flags[] = [{ c1_ma_secret: '瞞' }, { c1_ma_secret: '說破' }]
/** 斷竹竿給不給。 */
const pole = (ask: string, give: string, given: Step[], keep: Step[]): Step => ({ do: 'choose', ask, options: [
  { text: give, steps: [flag({ c1_pole: '給豆子', got_half: '' }), { do: 'look', who: 'yu', look: 'yuGo' }, ...given] },
  { text: '自己帶走', steps: [flag({ c1_pole: '帶走' }), ...keep] },
] })
const NO_RETURN: Fence = { zone: [[20, 13], [6, 3]], who: 'yu', text: '再看一次，就走不了了。' }

const leave: ActDef = {
  id: 'c1-10', title: '先欠著', map: 'wuling-town', tone: 'night', dark: true, run: true,
  hero: { who: 'yu', at: [41, 10], face: 'w', look: 'yuUmb' },
  cast: [
    { who: 'wen', at: [14, 6], unseen: true }, { who: 'luo', at: [29, 34], unseen: true }, { who: 'fang', at: [30, 6], unseen: true },
    { who: 'dou', at: [43, 38], face: 'w', away: true }, { who: 'cheng', at: [71, 41], face: 'w' },
  ],
  things: [...LAMPS, { id: 'ma-window', kind: 'window-light', at: [44, 35], hidden: true }, { id: 'given', kind: 'pole-down', at: [44, 36], hidden: true }, { id: 'missed', kind: 'pole-down', at: [69, 42], hidden: true }],
  steps: [
    { do: 'pose', who: 'cheng', pose: 'sit' },
    when(TOLD, [{ do: 'thing', show: ['ma-window'] }], [{ do: 'put', who: 'dou', at: [43, 38], face: 'w' }, { do: 'pose', who: 'dou', pose: 'busy' }]),
    goal('走過竹橋'),
    { do: 'points', need: [], until: [[29, 9], [5, 5]], points: [] },
    float('fang', '（夢話）那是嫩葉……別扯……'),
    { do: 'points', need: [], until: [[20, 16], [6, 5]], points: [] },
    { do: 'chat', lines: [['wen', '誰？'], ['yu', '第一。'], ['wen', '……右腳好多了。']] },
    { do: 'fence', fences: [NO_RETURN] },
    { do: 'points', need: [], until: [[37, 31], [6, 5]], points: [] },
    sound('abacus'),
    go('yu', [[36, 37]], { wait: true, face: 'n' }),
    { do: 'press', label: '寫' }, sound('knock'),
    { do: 'card', image: 'roast-post-close-18', text: '余歸欠一百二十三文。' }, wait(2.8), { do: 'card' },
    // 算盤停了一下，又響起來
    wait(1.4), sound('abacus'), wait(0.6), sound('abacus'),
    { do: 'points', need: [], until: [[41, 36], [6, 7]], points: [] },
    go('yu', [[41, 38]], { wait: true, face: 'e' }),
    when(TOLD, [
      say('c1-10-b', act('（麻叔家的窗關著，裡面有一盞小燈。）'), dou('我睡著了。'), yu('嗯。', '認真'), yu('第一式，我回來教。', '認真')),
      sound('blow'), { do: 'thing', hide: ['ma-window'] }, wait(0.8),
      say('c1-10-b2', act('（裡面沒有聲音。小燈熄了。）')),
      pole('斷掉的竹竿', '放在門口', [{ do: 'thing', show: ['given'] }, sound('knock')], []),
    ], [
      { do: 'pose', who: 'dou', pose: 'stand', face: 'w' },
      say('c1-10-a', dou('第一哥，你要去打壞人嗎？'), yu('我去看馬。', '認真'), dou('大俠都這樣說。你答應教我第一式。'), yu('答應了就算數。回來教。')),
      pole('斷掉的竹竿', '給豆子', [sound('knock'), say('c1-10-a1', dou('第一哥，它斷掉了耶。'), yu('短的好拿。你剛好。'))], [say('c1-10-a2', dou('那我自己削一根。'))]),
    ]),
    KEEP,
    { do: 'points', need: [], until: [[56, 37], [10, 8]], points: [] },
    float('yu', '我問到一半。你們姓程。'),
    { do: 'points', need: [], until: [[64, 38], [8, 6]], points: [] },
    goal(''),
    go('yu', [[66, 41]], { wait: true, face: 'e' }),
    { do: 'camera', view: { shot: 'battle', look: [68, 41], dist: 21, seconds: 1.4 } },
  ],
}

const COUNTED = [
  ['羅嬸', '羅嬸說完田的事，算盤打錯三次。我數了。'], ['程伯', '程伯說怕我出頭。……我偏要出頭。'], ['主角', '你中午就知道，傍晚才說。慢了半天。記上！'],
].map(([who, text]) => cheng(text, { c1_speak_first: who }))

const owe: ActDef = {
  id: 'c1-10b', title: '竹橋頭', map: 'wuling-town', tone: 'night', dark: true, seamless: true, run: true,
  hero: { who: 'yu', at: [66, 41], face: 'e', look: 'yuUmb' }, cast: [{ who: 'cheng', at: [71, 41], face: 'w' }],
  things: [...LAMPS, { id: 'missed', kind: 'pole-down', at: [67, 42], hidden: true }],
  steps: [
    when({ c1_pole: '給豆子' }, [{ do: 'look', who: 'yu', look: 'yuGo' }]),
    { do: 'pose', who: 'cheng', pose: 'sit' },
    { do: 'camera', view: { shot: 'battle', look: [68, 41], dist: 21, seconds: 1 } },
    say('c1-10-c', cheng('你走了，我跟誰比？'), yu('先贏過你自己。'), cheng('這種話你練了多久？'), yu('……從家裡走到這裡。')),
    sound('swish'), { do: 'press', label: '接住' },
    { do: 'thing', show: ['missed'] }, sound('knock'), wait(0.6),
    { do: 'pose', who: 'cheng', pose: 'stand', face: 'w' },
    say('c1-10-c2', cheng('你的第七格，十年了還是一樣爛！'), ...COUNTED),
    when({ c1_whistle: '給豆子' }, [float('cheng', '哨子給豆子了？那以後誰叫我？'), wait(2.6)], [float('cheng', '哨子也不吹一聲。'), wait(1.8), float('yu', '怕吵醒人。'), wait(1.6)]),
    { do: 'thing', hide: ['missed'] },
    { do: 'duel', foe: 'cheng', match: 'cheng-19', won: {}, lost: {} },
    say('c1-10-d',
      cheng('竹竿是我帶的！還我！'), act('（程不讓把兩根竹竿都收回去，夾在手臂下。）'), act('（他拿出小冊，翻開，又闔上。）'),
      cheng('這場先欠著。你不回來，我就寫我贏。'), cheng('你瞞我的那筆，也欠著。', KEPT), yu('好。', '認真')),
    { do: 'camera', view: { seconds: 1.4 } },
    go('cheng', [[70, 39]], { speed: 3, face: 's' }),
    goal('走過竹橋'),
    { do: 'fence', fences: [{ zone: [[56, 34], [8, 12]], who: 'yu', text: '再看一次，就走不了了。' }] },
    // 他出門時家裡是暗的
    { do: 'home', lit: true },
    { do: 'points', need: [], until: [[76, 38], [6, 6]], points: [
      { id: 'back', at: [73, 41], label: '回頭', steps: [
        { do: 'pose', who: 'yu', pose: 'stand', face: 'w' },
        { do: 'camera', view: { shot: 'wide', look: [60, 36], fog: [38, 90], seconds: 2 } }, wait(5.5),
        { do: 'camera', view: { seconds: 1.6 } }, wait(0.6),
      ] },
      { id: 'cheng', who: 'cheng', label: '說話', again: true, quiet: true, steps: [float('cheng', '走啊。看什麼。')] }, // 補
    ] },
    goal(''),
    go('yu', [[83, 41]], { wait: true, face: 'e' }), wait(0.8),
  ],
}

/* ------------------------------------------------ 章末　水缸滿了 */

const full: ActDef = {
  id: 'c1-11', title: '水缸滿了', map: 'wuling-town', tone: 'pale',
  // 這一段的主角是母親：沒有操作，只看著她
  hero: { who: 'mom', at: [42, 9], face: 'w' }, cast: [{ who: 'bo', at: [37, 11], face: 'e' }],
  things: [{ id: 'note', kind: 'paper', at: [39, 9] }, { id: 'buckets', kind: 'buckets', at: [47, 9] }, { id: 'cup', kind: 'desk-cup', at: [40, 8], hidden: true }],
  steps: [
    { do: 'camera', view: { look: [40, 9], dist: 21 } }, wait(1.6),
    say('c1-11-a', bo('原來知先生是妳家的人。'), bo('這些年，多謝妳年年去換茶。'), act('（母親張開嘴，一個字也沒說。）')),
    go('bo', [[36, 11], [23, 12], [22, 18]], { speed: 2.2, leave: true }), wait(3),
    go('mom', [[39, 10]], { speed: 2, wait: true, face: 'n' }), wait(0.8), sound('paper'), { do: 'thing', hide: ['note'] },
    { do: 'picture', picture: { ...note, id: 'note-mom' } },
    say('c1-11-b', act('（她的手停在「驛上看馬」那幾個字上。）')), wait(1),
    { do: 'camera', view: { look: [45, 9], dist: 17, seconds: 2.4 } },
    go('mom', [[45, 9]], { speed: 1.8, wait: true, face: 'e' }), wait(0.6),
    say('c1-11-c', act('（水滿到缸口，映出她的臉。）')), wait(1),
    { do: 'thing', show: ['cup'] }, { do: 'pose', who: 'mom', pose: 'stand', face: 'w' }, wait(0.8),
    { do: 'camera', view: { look: [41, 9], dist: 18, seconds: 2.6 } }, wait(5),
    sound('drip'), wait(1.6),
  ],
}

export const NIGHT: ActDef[] = [supper, chores, leave, owe, full]

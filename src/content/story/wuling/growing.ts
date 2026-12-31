import type { ActDef, Line, PictureDef, Step } from '../../acts/index.ts'
import { KEEPSAKES } from '../keepsakes.ts'

/**
 * 1-4　七十六比七十六。十歲、十三歲、十六歲各一場比武，對白照規格 02-growing.md 逐字。
 * 規格沒寫、為了讓玩家知道要做什麼而補的，後面註明「補」。
 */

const say = (id: string, ...lines: Line[]): Step => ({ do: 'say', passage: { id, lines } })
const said = (speaker: string | null) => (text: string, face?: string): Line => ({ speaker, text, ...(face ? { face } : {}) })
const [act, mom, luo] = [said(null), said('mom'), said('luo')]
const float = (who: string, text: string, after?: number): Step => ({ do: 'float', who, text, ...(after ? { after } : {}) })
const goal = (text: string): Step => ({ do: 'goal', text })
const sound = (id: string): Step => ({ do: 'sound', id })
const wait = (seconds: number): Step => ({ do: 'wait', seconds })

/** 每一段都由同一根柱子、同一聲哨開頭。 */
const age = (n: 10 | 13 | 16, text: string): Step[] => [{ do: 'card', image: `roast-post-close-${n}`, text }, wait(1.1), sound('whistle'), wait(1.9), { do: 'card' }]
/** 兩個人站定，鏡頭看著中間，門上的竹枝也在畫面裡。 */
const FACING: Step = { do: 'camera', view: { shot: 'battle', look: [30, 27], dist: 23 } }
/** 打完看誰剩得多，換第一句話；輸贏不影響後面。 */
const bout = (foe: string, match: string, flag: string, won: Step, lost: Step): Step[] => [
  { do: 'duel', foe, match, won: { [flag]: '贏' }, lost: { [flag]: '輸' } },
  { do: 'when', is: { [flag]: '贏' }, then: [won], else: [lost] },
]
/** 走不出這塊空地。 */
const yard = (who: string): Step => ({ do: 'fence', fences: [{ zone: [[23, 23], [16, 11]], keep: true, who, text: '打完再說。' }] })
const DOORS = { id: 'doors', kind: 'doors', at: [30, 21] as [number, number] }

const [yu8, ch9] = [said('yu8'), said('ch9')]
const chart = KEEPSAKES.chart.picture!
/** 只看落款那一格。 */
const seal: PictureDef = { ...chart, id: 'chart-seal', must: [0], panels: [{ ...chart.panels.at(-1)!, text: '知、名、不、具。' }] }

const ten: ActDef = {
  id: 'c1-04', title: '十歲', map: 'wuling-bamboo', tone: 'grove',
  hero: { who: 'yu8', at: [27, 27], face: 'e' }, cast: [{ who: 'ch9', at: [33, 27], face: 'w' }, { who: 'mom', at: [36, 32], face: 'w', away: true }],
  things: [DOORS, { id: 'twigs', kind: 'twigs-10', at: [28, 21] }],
  steps: [
    FACING, ...age(10, '十歲'), yard('yu8'),
    say('c1-04-a',
      ch9('我會一招新的。你打不到我。', '得意'),
      act('（他把竹竿豎在面前，整個人縮到後面。）'),
      yu8('你這樣也打不到我。'),
      ch9('……對喔。'),
      act('（他把竹竿放下來，想了一下，又豎回去。）')),
    ...bout('ch9', 'cheng-10', 'c1_ten_result', float('ch9', '你剛剛站著發呆，害我也發呆！'), float('yu8', '……竹竿會打回來。')),
    { do: 'put', who: 'mom', at: [36, 32], face: 'w' },
    { do: 'camera', view: null },
    goal('娘站在路口。'), // 補
    { do: 'reach', zone: [[33, 29], [6, 5]] },
    goal(''),
    { do: 'move', who: 'yu8', stops: [[34, 32]], wait: true, face: 'e' },
    { do: 'pose', who: 'ch9', pose: 'stand', face: 'n' },
    say('c1-04-b',
      act('（母親手上拿著那張圖。程不讓轉過去看竹子。）'),
      mom('竹竿斷三根。褲子破兩條。曬的茶，翻過四次。'),
      yu8('第四次是風。'),
      mom('不准再練。'),
      yu8('……我不能說好。說好就要算數。', '認真'),
      act('（她照著原來的摺痕，把圖一格一格摺回去。）'),
      mom('是你爹畫的。', '低頭'),
      act('（她把圖放回他手心，先走了。）')),
    { do: 'move', who: 'mom', stops: [[38, 34], [46, 34]], leave: true },
    { do: 'press', label: '打開' },
    sound('paper'),
    { do: 'picture', picture: seal },
    float('ch9', '我什麼都沒聽到。'),
    wait(3),
  ],
}

const yu13 = said('yu13rag')
const thirteen: ActDef = {
  id: 'c1-04b', title: '十三歲　曬場', map: 'wuling-town', tone: 'qing',
  hero: { who: 'yu13rag', at: [28, 40], face: 'w' }, cast: [{ who: 'luo', at: [30, 36], face: 's' }, { who: 'ch13', at: [36, 37], face: 'w' }],
  things: [{ id: 'target', kind: 'target', at: [33, 39] }, { id: 'target-down', kind: 'target-down', at: [33, 39], hidden: true }],
  steps: [
    { do: 'pose', who: 'luo', pose: 'busy' },
    { do: 'fence', fences: [{ zone: [[22, 36], [16, 8]], keep: true, who: 'yu13rag', text: '打完再說。' }] },
    ...age(13, '十三歲'), sound('abacus'),
    say('c1-04-c', yu13('羅嬸，妳看，我會搶先出手了！'), luo('看一次三文。')),
    goal('對著竹靶搶先出手。'), // 補
    { do: 'points', need: ['target'], points: [
      { id: 'target', at: [31, 39], on: [33, 39, 1.6], label: '破勢', steps: [
        { do: 'move', who: 'yu13rag', stops: [[31, 39]], wait: true, face: 'e' },
        { do: 'pose', who: 'yu13rag', pose: 'lunge' }, sound('swish'), wait(0.2),
        { do: 'thing', show: ['target-down'], hide: ['target'] }, sound('knock'), sound('snap'), wait(0.7),
        { do: 'pose', who: 'yu13rag', pose: 'stand' },
      ] },
      { id: 'luo', who: 'luo', label: '說話', again: true, quiet: true, steps: [sound('abacus'), float('luo', '要表演就快。水快開了。')] },
    ] },
    goal(''),
    { do: 'pose', who: 'yu13rag', pose: 'crouch' },
    say('c1-04-d',
      act('（布條斷了。他兩手抓住褲頭。）'),
      luo('招式沒看清楚。褲帶斷得倒是很快。'),
      yu13('……是褲帶搶先出手。'),
      luo('拿去。過年剩的，不值錢。'),
      act('（一條朱紅色的布丟過來，蓋在他頭上。）')),
    sound('swish'),
    float('ch13', '笑完了沒？打不打？'),
    wait(2.6),
  ],
}

const thirteenBout: ActDef = {
  id: 'c1-04c', title: '十三歲　比武', map: 'wuling-bamboo', tone: 'grove',
  hero: { who: 'yu13', at: [27, 27], face: 'e' }, cast: [{ who: 'ch13', at: [33, 27], face: 'w' }],
  things: [DOORS, { id: 'twigs', kind: 'twigs-full', at: [28, 21] }],
  steps: [
    FACING, wait(0.8),
    // 補：氣怎麼來、破勢什麼時候用，只在這裡說一次
    say('c1-04-c2', said('ch13')('先說好！打一下、擋一下，都會多一口氣。不准偷攢！'), said('ch13')('我手往後拉的時候，也不准搶先！……當我沒說。')),
    ...bout('ch13', 'cheng-13', 'c1_thirteen_result', float('ch13', '褲帶不算兵器！'), float('ch13', '抓著褲子打，當然輸。')), wait(3),
  ],
}

const [yu, cheng] = [said('yu'), said('cheng16')]
const sixteen: ActDef = {
  id: 'c1-04d', title: '十六歲', map: 'wuling-bamboo', tone: 'dusk',
  hero: { who: 'yu', at: [27, 27], face: 'e' }, cast: [{ who: 'cheng16', at: [33, 27], face: 'w' }, { who: 'mom', at: [38, 33], face: 'w', away: true, lamp: true }],
  things: [DOORS, { id: 'twigs', kind: 'twigs-full', at: [28, 21] }, { id: 'pole', kind: 'pole-down', at: [28, 28], hidden: true }],
  steps: [
    FACING, ...age(16, '十六歲'),
    say('c1-04-e',
      yu('你的鞋呢？'), cheng('昨晚被偷了！就偷一隻！'),
      yu('……一隻？'), cheng('我左腳的鞋比較好！賊有眼光！'),
      yu('方大哥的斗笠，許阿公的半包花生，你的鞋。'), yu('……他是不是很窮？')),
    float('cheng16', '窮也不能只穿一隻！'),
    wait(1.6),
    { do: 'duel', foe: 'cheng16', match: 'cheng-16', won: {}, lost: {} },
    { do: 'thing', show: ['pole'] }, { do: 'look', who: 'yu', look: 'yuEmpty' }, sound('knock'),
    { do: 'pose', who: 'yu', pose: 'crouch' },
    wait(1.4),
    { do: 'put', who: 'mom', at: [38, 33], face: 'w', lamp: true },
    { do: 'move', who: 'mom', stops: [[32, 30], [28, 28]], speed: 3.4, wait: true, face: 'w' },
    { do: 'camera', view: { shot: 'battle', look: [28.4, 27], dist: 16, seconds: 1.2 } },
    { do: 'pose', who: 'mom', pose: 'crouch' },
    say('c1-04-f',
      act('（母親蹲下來，捲起他的袖子。）'),
      mom('手給我。'), yu('不痛。'), mom('你手一痛，就數東西。'),
      yu('……七、八、九。', '忍痛'), mom('別數了。慢慢吸。')),
    { do: 'breathe', times: 3 },
    say('c1-04-f2',
      act('（手不抖了。她把燈籠放低，看見他手腕上那道舊疤。）'),
      yu('娘，這個傷哪來的？'), mom('你還不會走路的時候。', '低頭'),
      yu('我是問怎麼來的。', '認真'), mom('……今年墳前的茶，你去換。十一杯。', '停住')),
    { do: 'pose', who: 'mom', pose: 'stand' },
    { do: 'thing', hide: ['pole'] }, { do: 'look', who: 'yu' },
    { do: 'camera', view: { shot: 'battle', look: [30, 27], dist: 23, seconds: 1.4 } },
    { do: 'move', who: 'mom', stops: [[32, 30], [36, 31]], speed: 3.4, wait: true, face: 'w' },
    sound('wind'),
    ...bout('cheng16', 'cheng-16b', 'c1_sixteen_result', float('cheng16', '手壞了還能打！不公平！'), float('cheng16', '手壞的不算。這場不算。')),
    wait(2.8),
    { do: 'page', image: 'small-book-tally', aside: '那場風大，不算。' }, sound('paper'),
    wait(1.2),
    { do: 'press', label: '闔上' },
    { do: 'page' }, sound('paper'),
    wait(0.8), sound('whistle'), wait(1.6),
  ],
}

export const GROWING: ActDef[] = [ten, thirteen, thirteenBout, sixteen]

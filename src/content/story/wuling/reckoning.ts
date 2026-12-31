import type { ActDef, Fence, Flags, Option, PictureDef, Stand, Step, Thing } from '../../acts/index.ts'
import type { Pt } from '../../maps/index.ts'
import { ERRAND } from './noon.ts'
import { flag, float, go, goal, KEEP, said, say, sound, wait, when } from './write.ts'

/**
 * 1-8　攤開的帳。傍晚在曬場，天黑後提著燈走到墳前。對白照規格 03-day.md 逐字；規格沒寫而補的，後面註明「補」。
 */

const [act, yu, mom, luo, ma, dou, bo, cheng, fang, ding, xu, cai] = [null, 'yu', 'mom', 'luo', 'ma', 'dou', 'bo', 'cheng', 'fang', 'ding', 'xu', 'cai'].map(said)

/** 前排六人左右錯開，後排四人從縫隙裡露出來；程不讓在茶焙西邊的牆角。
 *  28 與 32 這兩直行空著：阿歸與程不讓背對鏡頭站在前面，後面不能有人。 */
const CROWD: Stand[] = [
  { who: 'luo', at: [30, 37], face: 's' }, { who: 'bo', at: [26, 38], face: 's' }, { who: 'mom', at: [24, 40], face: 'e' },
  { who: 'fang', at: [35, 38], face: 's' }, { who: 'ma', at: [37, 39], face: 'e' }, { who: 'dou', at: [38, 38], face: 's' },
  { who: 'xu', at: [23, 36], face: 's' }, { who: 'cai', at: [25, 36], face: 's' }, { who: 'ding', at: [34, 36], face: 's' }, { who: 'he', at: [36, 36], face: 's' },
  { who: 'cheng', at: [22, 37], face: 'e' },
]
const SHEETS: Pt[] = [[31, 40], [32, 40], [33, 41], [31, 41], [34, 40], [33, 40], [32, 41], [34, 41]]
const sheets = (from: number, to: number): Step[] => SHEETS.slice(from, to).flatMap((_, i) => [{ do: 'thing', show: [`sheet-${from + i}`] } as Step, sound('paper'), wait(0.35)])

const ledger: PictureDef = {
  id: 'ledger', title: '帳本', image: 'ledger', must: [0, 1],
  panels: [
    { name: '帳本', text: '初八，二更止。旁邊一行：甕一口。', next: '劃掉' },
    { name: '劃掉', text: '甕那一行，劃掉了。' },
  ].map((p, i) => ({ ...p, sheet: {
    image: 'ledger', size: [460, 400],
    ink: [{ text: '初八，余歸刷鍋，二更止。', rect: [287, 58, 32, 304], size: 24, line: 1.3 }, { text: '甕一口', rect: [247, 58, 32, 304], size: 24, line: 1.3 }],
    ...(i ? { match: { image: 'ledger-strike', from: [0, 0, 1, 1], at: [243, 50, 40, 100] } } : {}),
  } })),
}

/** 兩次遞證物用同一張清單，只有正解不同；拿錯了可以重選。 */
const evidence = (n: 1 | 2): Step => {
  const wrong = (text: string, ...lines: Parameters<typeof say>[1][]): Option => ({ text, again: true, steps: [say(`c1-08-no-${n}-${text}`, ...lines)] })
  const right = (text: string): Option => ({ text, right: true, steps: [] })
  return { do: 'choose', ask: n === 1 ? '甕是什麼時候挖的？拿什麼給大家看？' : '那時候你人在哪裡？拿什麼給大家看？', options: [
    wrong('斷竹竿', luo('這個只證明你又弄斷一根！')),
    n === 1 ? right('芋葉包的土') : wrong('芋葉包的土', fang('土看過了。人呢？')),
    n === 1 ? wrong('羅嬸的帳本', luo('帳本記的是人，不是土！')) : right('羅嬸的帳本'),
    wrong('竹籃', fang('你要請我們喝茶？')),
    n === 1 ? wrong('懷裡的信', act('（程伯咳了一聲。）'), bo('阿歸……先說土。')) : wrong('懷裡的信', act('（程伯咳得更大聲。）'), bo('阿歸。')),
  ] }
}

const MINE = '我家那塊最好。我每年都想說，每年都太忙。'
const [HE, SHE, ME]: Flags[] = [{ c1_speak_first: '程伯' }, { c1_speak_first: '羅嬸' }, { c1_speak_first: '主角' }]
const TALKING: Fence = { zone: [[22, 38], [16, 6]], keep: true, who: 'yu', text: '話還沒說完。' }

const yard: ActDef = {
  id: 'c1-08', title: '攤開的帳', map: 'wuling-town', tone: 'dusk', run: true,
  hero: { who: 'yu', at: [39, 27], face: 's', look: 'yuBare' }, cast: CROWD.map((c) => ({ ...c, away: true })),
  things: SHEETS.map((at, i): Thing => ({ id: `sheet-${i}`, kind: 'paper', at, hidden: true })),
  steps: [
    // 支線還沒做完，天就還不算黑：外面只有羅嬸和豆子
    when({ c1_bead: '進行中' }, [
      { do: 'put', who: 'luo', at: [34, 37], face: 's' }, { do: 'put', who: 'dou', at: [44, 41], face: 's' },
      float('yu', '我答應過人家，還沒做完。'),
      when({ got_bead: '有' }, [goal('把算盤珠還給羅嬸')], [goal('把算盤珠找回來')]), // 補
      { do: 'points', need: [], done: { c1_bead_back: '有' }, points: ERRAND },
      goal(''),
      ...CROWD.filter((c) => c.who !== 'luo' && c.who !== 'dou').flatMap((c, i): Step[] => [{ do: 'put', who: c.who, at: [47 + (i % 4), 40 + (i % 3)], face: 'w' }, go(c.who, [c.at], { speed: 4.6, face: c.face ?? 's' })]),
      ...CROWD.filter((c) => c.who === 'luo' || c.who === 'dou').map((c) => go(c.who, [c.at], { speed: 4, face: 's' })),
      wait(4),
    ], CROWD.map((c): Step => ({ do: 'put', who: c.who, at: c.at, face: c.face ?? 's' }))),
    goal('到茶焙，把話說清楚'), // 補
    { do: 'fence', fences: [{ zone: [[37, 22], [6, 3]], who: 'yu', text: '他們在等我。' }] }, // 補
    { do: 'points', need: [], until: [[30, 38], [13, 6]], points: [] },
    goal(''),
    { do: 'fence', fences: [TALKING] },
    go('yu', [[33, 42], [28, 42]], { wait: true, face: 'n' }),
    { do: 'camera', view: { look: [27, 40], dist: 25, seconds: 1.4 } },
    say('c1-08-a', luo('天黑了。交代呢？'),
      ...['我問了一圈。大家都說是別人。', '羅嬸說麻叔，麻叔說蔡順，蔡順說方大哥。', '方大哥說何師傅，何師傅說許阿公，許阿公說丁二嫂。', '丁二嫂說溫老爹，溫老爹說羅嬸。'].map((text) => yu(text, { c1_asked_all: '是' })),
      luo('……我問的是交代，不是點名。', { c1_asked_all: '是' }),
      fang('等等等等，我頭昏。到底什麼時候挖的？')),
    goal('說清楚自己沒開甕'),
    evidence(1),
    sound('rustle'),
    say('c1-08-e1',
      yu('土翻開了，上面還有露水。跟草上一樣多。', '認真'), fang('露水半夜才下，採茶的都知道！那是前半夜挖的！'),
      ding('前半夜？前半夜我在餵奶。第一呢？第一在哪裡？')),
    evidence(2),
    say('c1-08-e2',
      yu('羅嬸，妳的帳本，翻到昨天。', '認真'), luo('「初八，余歸刷鍋，二更止。」……我自己寫的。'), mom('二更回來，鞋脫在門內。沒再出去。')),
    sound('paper'), { do: 'picture', picture: ledger }, sound('swish'),
    say('c1-08-e3', luo('墨錢三文，記你帳上！'), yu('是妳寫錯的。'), luo('寫錯也要墨！')),
    flag({ c1_debt_123: '有', got_soil: '' }), KEEP,
    goal(''),
    say('c1-08-b',
      xu('那到底誰挖的？我這把老骨頭，鏟子都舉不動。'),
      yu('溫老爹一更聽見腳步。村裡沒有那個人。', '認真', { c1_day_wen: '有' }),
      yu('不知道。可是八張紙，一張也沒少。', '認真'), act('（沒有人接話。八家人都看著地上。）'), cheng('什麼八張紙？')),
    ...['luo', 'fang', 'dou', 'ding', 'he'].map((who): Step => ({ do: 'pose', who, pose: 'stand', face: 'w' })),
    go('cheng', [[22, 43], [30, 43], [32, 42]], { speed: 3.4, wait: true, face: 'n' }),
    ...['luo', 'fang', 'dou', 'ding', 'he'].map((who): Step => ({ do: 'pose', who, pose: 'stand', face: 's' })),
    { do: 'choose', ask: '程不讓看著每一個人。', options: [
      { text: '看著羅嬸', steps: [flag(SHE), say('c1-08-s1', luo('田是程家的。我們種了十九年。'), luo(MINE), bo('……是我叫他們別說。'))] },
      { text: '看著程伯', steps: [flag(HE), say('c1-08-s2', bo('不讓。田……是程家的。是我叫他們別說。'), cheng('為什麼？'), bo('我怕……怕你一出頭，那些人又回來。'), luo(MINE))] },
      { text: '自己說', steps: [flag(ME), say('c1-08-s3', yu('田是你家的。八戶種了十九年。說好要還，就要算數。', '認真'), cheng('你什麼時候知道的？'), yu('今天中午。', '認真'), luo('……他說的對。我每年都想說，每年都太忙。'))] },
    ] },
    say('c1-08-open', act('（程伯解開布包。八戶一家一家走上來，認回自己那張，攤在程不讓腳邊。）')),
    ...sheets(0, 4),
    { do: 'press', label: '替他們攤開' }, // 補：糊掉名字的三張由玩家攤
    ...sheets(4, 7),
    { do: 'look', who: 'ma', look: 'maPaper' },
    { do: 'pose', who: 'ma', pose: 'stand', face: 'w' },
    say('c1-08-m', act('（攤到第七張就停了。麻叔把自己那張抱在胸口。）'), ma('這張，這張糊了。小事。我拿回去，晾一晾。'), cheng('阿歸。你今天問過他。')),
    { do: 'choose', ask: '麻叔看著你。', options: [
      { text: '「他想把田賣了。」', steps: [
        flag({ c1_ma_secret: '說破' }),
        say('c1-08-m1', yu('他想把田賣了，還債。', '認真'), act('（麻叔沒有看任何人。）'), luo('債，茶焙公帳先墊！人留下來，一文一文還！'), dou('爹，這也是小事嗎？'), act('（麻叔把那張紙放下來。第八張。放得很輕。）')),
      ] },
      { text: '「他家的豬跑了。」', steps: [
        flag({ c1_ma_secret: '瞞' }),
        say('c1-08-m2', yu('……他家的豬跑了。', '認真'), cheng('……喔。')),
        { do: 'page', image: 'small-book', aside: '瞞我一次。' }, sound('paper'),
        say('c1-08-m3', act('（他拿出小冊，寫了一筆：「瞞我一次」。）')),
        { do: 'page' },
        say('c1-08-m4', ma('對對，豬！豬！'), dou('第一哥抓的！用沒有名字的那招！'), act('（麻叔把那張紙放下來。第八張。放得很快。）')),
      ] },
    ] },
    { do: 'look', who: 'ma' }, ...sheets(7, 8),
    { do: 'camera', view: { look: [29, 41], dist: 19, seconds: 1.4 } },
    { do: 'pose', who: 'cheng', pose: 'stand', face: 's' },
    say('c1-08-c1', cheng('……霧嶺程家第九代，程不讓！'), bo('不讓，這裡沒有外人。'), act('（程不讓低頭看著八張紙，看了很久。）')),
    { do: 'pose', who: 'cheng', pose: 'stand', face: 'n' },
    say('c1-08-c', cheng('照種！每年一擔茶，拿去修墳。記上！'), yu('你不看一下契約？'), cheng('不看。字太多。')),
    { do: 'camera', view: { look: [27, 40], dist: 25, seconds: 1.6 } },
    say('c1-08-lamps', act('（沒有人說謝謝。各家從牆邊拿起自己的燈籠。羅嬸拿起兩盞，一盞塞進程不讓手裡。）')),
    wait(0.5),
  ],
}

/** 十一座墳，後排五座、前排六座；最後一盞是後排最旁邊那座。 */
const GRAVES: Pt[] = [[70, 36], [66, 36], [62, 36], [58, 36], [54, 36], [50, 36], [68, 31], [64, 31], [60, 31], [56, 31], [52, 31]]
const lit = (who: string, at: Pt): Stand => ({ who, at, face: 'e', look: `${who}Lamp`, lamp: true })
/** 誰走到哪裡停下：前後排墳之間的空地留給說話的人，其他人站在路上。 */
const PLACES: [who: string, at: Pt, speed: number][] = [
  ['cheng', [60, 39], 3.7], ['fang', [66, 40], 4], ['ding', [64, 39], 3.8], ['he', [68, 40], 3.9], ['cai', [58, 39], 3.6],
  ['luo', [62, 40], 3.5], ['ma', [71, 40], 3.7], ['dou', [70, 39], 3.9], ['xu', [73, 39], 4.2],
]

const lanterns: ActDef = {
  id: 'c1-08b', title: '十一盞燈', map: 'wuling-town', tone: 'night',
  hero: { who: 'yu', at: [35, 41], face: 'e', look: 'yuBare' },
  cast: [
    lit('bo', [38, 41]), lit('cheng', [36, 39]), lit('luo', [33, 40]), lit('fang', [40, 40]), lit('ding', [34, 39]), lit('he', [38, 39]), lit('cai', [32, 41]), lit('dou', [30, 40]), lit('xu', [29, 41]),
    { who: 'ma', at: [31, 40], face: 'e' }, { who: 'mom', at: [33, 42], face: 'e' },
  ],
  things: GRAVES.map((at, i): Thing => ({ id: `lamp-${i}`, kind: 'grave-lamp', at, hidden: true })),
  steps: [
    { do: 'fence', fences: [{ zone: [[36, 27], [8, 8]], who: 'luo', text: '往這邊！' }, { zone: [[8, 30], [15, 16]], who: 'luo', text: '往這邊！' }, { zone: [[73, 36], [5, 11]], who: 'yu', text: '今天又沒有要出門。' }] },
    goal('和大家走到墳前'),
    go('bo', [[50, 41], [54, 38], [53, 30]], { speed: 3.4, face: 'w' }),
    ...PLACES.map(([who, at, speed]) => go(who, [[48, 41], at], { speed, face: 'n' })),
    go('mom', [[48, 42], [52, 38], [51, 34]], { speed: 3.2, face: 'n' }),
    { do: 'points', need: [], until: [[50, 37], [22, 7]], points: [] },
    goal(''),
    go('yu', [[56, 38], [56, 34]], { wait: true, face: 'e' }),
    { do: 'camera', view: { look: [60, 36], dist: 34, seconds: 1.8 } },
    // 一家一盞
    ...GRAVES.slice(0, 10).flatMap((_, i): Step[] => [{ do: 'thing', show: [`lamp-${i}`] }, sound('cup'), wait(0.42)]),
    ...['bo', ...PLACES.map(([who]) => who).filter((who) => who !== 'ma')].map((who): Step => ({ do: 'look', who, lamp: false })),
    { do: 'camera', view: { seconds: 1.4 } },
    say('c1-08-last', act('（母親把最後一盞遞給他。）')), // 補
    goal('放好最後一盞燈'), // 補
    { do: 'fence', fences: [{ zone: [[48, 28], [27, 17]], keep: true, who: 'yu', text: '還有一盞。' }] }, // 補
    { do: 'points', need: ['lamp'], points: [{ id: 'lamp', at: [52, 32], on: [52, 31, 0.6], label: '放下燈', steps: [{ do: 'pose', who: 'yu', pose: 'crouch', face: 'n' }, wait(0.5), { do: 'thing', show: ['lamp-10'] }, sound('cup'), { do: 'pose', who: 'yu', pose: 'stand' }] }] },
    goal(''),
    { do: 'camera', view: { look: [60, 36], dist: 34, seconds: 1.8 } }, wait(3),
    go('yu', [[55, 34]], { wait: true, face: 'w' }),
    go('cai', [[57, 38], [57, 34]], { speed: 4, wait: true, face: 'w' }),
    { do: 'camera', view: { look: [54, 34], dist: 20, seconds: 1.4 } },
    { do: 'pose', who: 'bo', pose: 'stand', face: 'e' },
    say('c1-08-d1', bo('修墳的銀子……是一位知先生留的。景和三年正月，冷得很。'), bo('誰也沒見過他的臉。只留下銀子……和一封信。')),
    go('mom', [[51, 32]], { speed: 2.6, wait: true, face: 'n' }), sound('pour'), wait(1.4), sound('pour'),
    say('c1-08-d2', act('（母親往墳前倒茶。倒到一半，停了一下，又倒完。）'), yu('……姓知？', '認真'), bo('信上是這麼落款的。'), cai('那信呢？'), act('（程伯看了阿歸一眼。）'), bo('沒事。信的事，晚點再說。')),
    { do: 'camera', view: { look: [60, 36], dist: 34, seconds: 2 } },
    ...PLACES.map(([who], i): Step => go(who, [[48 - (i % 3), 41], [40, 41]], { speed: 2.6 + (i % 3) * 0.3, leave: true })),
    wait(3.4),
  ],
}

export const RECKONING: ActDef[] = [yard, lanterns]

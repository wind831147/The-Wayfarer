import type { ActDef, Fence, Flags, Line, Point, Step } from '../../acts/index.ts'
import type { Pt } from '../../maps/index.ts'
import { KEEPSAKES } from '../keepsakes.ts'

/**
 * 1-1～1-3　八歲這一天。對白、浮字、站位照 docs/story-drafts/ch1-production/01-childhood.md 逐字，
 * 要改字先改那一份。規格沒寫、為了讓玩家知道要做什麼而補的目標文字，後面註明「補」。
 */

const [YU, MOM, CH] = ['yu8', 'mom', 'ch9']
const say = (id: string, ...lines: Line[]): Step => ({ do: 'say', passage: { id, lines } })
const said = (speaker: string | null) => (text: string, face?: string, when?: Flags): Line => ({ speaker, text, ...(face ? { face } : {}), ...(when ? { when } : {}) })
const [act, yu, mom, ch] = [said(null), said(YU), said(MOM), said(CH)]
const float = (who: string, text: string, after?: number): Step => ({ do: 'float', who, text, ...(after ? { after } : {}) })
const goal = (text: string): Step => ({ do: 'goal', text })
const sound = (id: string): Step => ({ do: 'sound', id })

/* ------------------------------------------------ 1-1　十一杯茶 */

const FRONT: Pt[] = [[50, 36], [54, 36], [58, 36], [62, 36], [66, 36], [70, 36]]
const BACK: Pt[] = [[52, 31], [56, 31], [60, 31], [64, 31], [68, 31]]
/** 母親先倒前排，由西往東；再倒後排，由東往西，最後停在離牆角最近的那座。 */
const POURED = [...FRONT, ...[...BACK].reverse()]
const south = ([x, z]: Pt): Pt => [x, z + 1]
/** 倒茶時站在碑的西南邊：背對躲著的人，又不會擋住茶盞。 */
const beside = ([x, z]: Pt): Pt => [x - 1, z + 1]

const follow: ActDef = {
  id: 'c1-01', title: '十一杯茶', map: 'wuling-town', tone: 'night',
  hero: { who: YU, at: [47, 8], face: 'w' }, cast: [{ who: MOM, at: [38, 9], face: 'w', lamp: true }],
  things: [{ id: 'tray', kind: 'tray', at: [43, 13] }],
  noRun: '不能跑。有聲音。',
  steps: [
    // 遠近和平常一樣，寫出來是因為整段都要看得到娘
    { do: 'camera', view: { dist: 30 } },
    goal('跟著娘。別被看見。'),
    { do: 'pose', who: YU, pose: 'crouch' },
    sound('drip'),
    { do: 'fence', fences: [{ zone: [[8, 14], [5, 8]], who: YU, text: '那邊沒有燈。' }] },
    { do: 'hint', text: 'WASD 走路　或按住滑鼠', touch: '手指按著地面　往那邊走', stick: '左邊按住　推著走', until: 'walk', after: 1.4 },
    float(YU, '天還沒亮，娘要去哪裡？', 2),
    { do: 'wait', seconds: 0.6 },
    { do: 'follow', who: MOM, handover: 1.4,
      route: [[47, 8], [47, 10], [38, 10], [25, 11], [23, 12], [23, 18], [26, 19], [39, 19], [40, 22], [40, 34], [44, 37], [50, 37]],
      stops: [
        { kind: 'stairs', at: [26, 19], half: '今天石階好亮。' },
        { kind: 'lantern', at: [31, 19], back: [23, 16], hint: '燈籠停了，先別動。' },
        { kind: 'lantern', at: [39, 19], back: [31, 19], hint: '先別動。' },
        { kind: 'stairs', at: [40, 34] },
        { kind: 'lantern', at: [44, 37], back: [39, 30], hint: '先別動。' },
      ],
      // 她到了墳前，他也下了石階，就自動躲到牆角
      until: [[34, 29], [16, 14]],
      says: { seen: ['縮回來，縮回來。', '她沒看見。應該沒有。', '我是竹子。我是竹子。'], close: '太近了。', ahead: '不能走到娘前面。', back: '娘往下走了。' } },
  ],
}

const graves: ActDef = {
  id: 'c1-01b', title: '墳前', map: 'wuling-town', tone: 'night', seamless: true,
  hero: { who: YU, at: [48, 35], face: 'e' }, cast: [{ who: MOM, at: [50, 37], face: 'n', lamp: true }],
  // 這一關能走動時，娘早就知道他在了，不必再怕有聲音
  noRun: '娘說過，這裡不能跑。',
  things: [{ id: 'tray', kind: 'tray', at: [43, 13] }, ...POURED.map((at, i) => ({ id: `cup-${i + 1}`, kind: 'cup', at, hidden: true }))],
  steps: [
    { do: 'fence', fences: [] },
    { do: 'move', who: YU, stops: [[48, 35]], wait: true, face: 'e' },
    { do: 'pose', who: YU, pose: 'crouch' },
    // 十一座墳全進畫面，阿歸在左邊
    { do: 'camera', view: { look: [60, 35], dist: 34, seconds: 1.6 } },
    goal('數一數，娘倒了幾杯'), // 補
    // 這一段不能走路，要說出來，不然像是卡住了
    { do: 'hint', text: '躲好別動　她倒一杯，按 E 數一聲', touch: '躲好別動　她倒一杯，按「數」', until: 7, after: 1 },
    { do: 'count', who: MOM, label: '數', words: ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一'], spots: POURED.map((at, i) => ({ at: beside(at), over: at, thing: `cup-${i + 1}` })) },
    // 數完了，目標和按鍵馬上換掉：他想看清楚，往前挪了一步
    goal('靠近一點看'), // 補
    { do: 'press', label: '探頭看', auto: 4 },
    goal(''),
    { do: 'pose', who: YU, pose: 'stand' },
    { do: 'move', who: YU, stops: [[49, 35]], speed: 2, wait: true, face: 'e' },
    sound('snap'),
    // 站在前排的碑後面，不擋後排收杯子的路
    { do: 'move', who: MOM, stops: [[54, 35]], face: 'e' },
    { do: 'camera', view: { seconds: 1.6 } },
    { do: 'wait', seconds: 0.5 },
    say('c1-01-a',
      act('（啪。腳邊的樹枝斷了。）'),
      mom('冷不冷？'),
      act('（她沒有回頭，從籃子裡拿出他的小外衣。）'),
      yu('……妳什麼時候知道的？', '愣住'),
      mom('水缸那裡。'),
      yu('那裡是一開始！'),
      mom('茶涼了。後面那排你收，杯子拿穩。')),
    goal('收後面那排的杯子'), // 補
    { do: 'fence', fences: [{ zone: [[48, 28], [27, 17]], keep: true, who: YU, text: '還有杯子。' }] },
    { do: 'points', need: BACK.map((_, i) => `cup-${i}`), count: 'cup',
      tally: { 1: [float(YU, '這塊沒有字。')], 3: [float(YU, '這塊也沒有。')] },
      points: [
        ...BACK.map((at, i): Point => ({ id: `cup-${i}`, at: south(at), on: [...at, 0.4], label: '收杯子', steps: [sound('cup'), { do: 'thing', hide: [`cup-${11 - i}`] }] })),
        { id: 'mom', who: MOM, label: '說話', again: true, quiet: true, steps: [say('c1-01-mom', mom('還有杯子。'))] },
      ] },
    goal(''),
    // 站到後排中間、前排兩座碑的空隙：鏡頭推近，看得到他的臉
    { do: 'camera', view: { look: [60, 34], dist: 15, seconds: 1.4 } },
    { do: 'move', who: MOM, stops: [[59, 33]], face: 'e' },
    { do: 'move', who: YU, stops: [[61, 33]], wait: true, face: 'w' },
    say('c1-01-b',
      yu('娘，他們的名字呢？'),
      mom('沒有人刻。')),
    { do: 'pose', who: YU, pose: 'stand', face: 's' },
    say('c1-01-b2',
      act('（阿歸站直，對著十一座墳，吸了一大口氣。）'),
      yu('我叫阿歸。等我當了天下第一，回來替你們刻名字。', '認真'),
      mom('你又不知道他們叫什麼。'),
      yu('那我先去問。')),
    { do: 'flag', set: { c1_promise_names: '有' } },
    { do: 'fence', fences: [] },
    { do: 'camera', view: { seconds: 1.4 } },
    { do: 'move', who: MOM, stops: [[60, 39]], face: 'w' },
    { do: 'move', who: YU, stops: [[58, 39]], wait: true, face: 'e' },
    { do: 'wait', seconds: 0.4 },
    { do: 'put', who: MOM, at: [60, 39], lamp: false },
    { do: 'put', who: YU, at: [58, 39], lamp: true },
    { do: 'press', label: '吹熄' },
    sound('blow'),
    { do: 'put', who: YU, at: [58, 39], lamp: false },
    { do: 'wait', seconds: 0.6 },
    { do: 'pose', who: YU, pose: 'stand', face: 'n' },
    { do: 'pose', who: MOM, pose: 'stand', face: 'n' },
    // 只有站在這裡、鏡頭放低，才看得到村子最高的地方那一盞；往東挪一點，家才會落在麻叔家屋頂與老樟樹中間
    { do: 'camera', view: { shot: 'wide', look: [62, 39], fog: [38, 84], seconds: 1.8 } },
    { do: 'wait', seconds: 1.9 },
    say('c1-01-c',
      act('（霧裡只剩一點光，在村子最高的地方。）'),
      yu('娘，家裡的燈忘了吹。'),
      mom('留著的。看得見，才走得回去。')),
    sound('rooster'),
    { do: 'wait', seconds: 1.8 },
  ],
}

/* ------------------------------------------------ 1-2　硯盒 */

const STAIR_MOUTH: Fence['zone'] = [[21, 13], [4, 1]]
const look = (id: string, at: Pt, on: Point['on'], label: string, ...lines: Line[]): Point => ({ id, at, on, label, quiet: true, again: true, steps: [say(`c1-02-${id}`, ...lines)] })
/** 可看可不看的東西。 */
const YARD = [
  look('sieve', [43, 12], [43, 13, 0.5], '看竹篩', act('茶葉一片一片排好，誰也沒壓到誰。')),
  look('firewood', [49, 7], undefined, '看柴堆', act('娘劈的，每根都一樣長。')),
  look('shoes', [43, 9], [43, 8, 0.1], '看門口', act('兩雙鞋，一大一小。')),
]
/** 簷下寫字桌上的東西離地多高。 */
const DESK = 0.9
const EMPTY = look('empty', [39, 9], [39, 8, DESK], '看硯盒', act('空的。'))

const inkbox: ActDef = {
  id: 'c1-02', title: '硯盒', map: 'wuling-town', tone: 'qing',
  hero: { who: YU, at: [46, 10], face: 'w' },
  cast: [{ who: MOM, at: [41, 9], face: 'n' }, { who: CH, at: [32, 7], face: 'e', away: true }],
  things: [
    { id: 'inkbox', kind: 'inkbox', at: [39, 8] }, { id: 'pack', kind: 'pack', at: [40, 8] }, { id: 'sheet', kind: 'sheet', at: [39, 9], hidden: true }, { id: 'shoes', kind: 'shoes', at: [43, 8] },
    { id: 'pole', kind: 'pole', at: [48, 12] }, { id: 'pole-down', kind: 'pole-down', at: [46, 13], hidden: true },
    { id: 'tray', kind: 'tray', at: [43, 13] }, { id: 'tray-over', kind: 'tray-over', at: [43, 13], hidden: true },
    { id: 'pole-rolled', kind: 'pole-down', at: [44, 13], hidden: true },
    { id: 'leaves-1', kind: 'leaves-1', at: [41, 13], hidden: true }, { id: 'leaves-2', kind: 'leaves-2', at: [42, 11], hidden: true }, { id: 'leaves-3', kind: 'leaves-3', at: [45, 13], hidden: true },
  ],
  steps: [
    goal('問娘，他們是誰'),
    { do: 'pose', who: MOM, pose: 'busy', face: 's' },
    { do: 'fence', fences: [{ zone: STAIR_MOUTH, who: YU, text: '先看一下硯盒。看一下就好。' }] },
    { do: 'points', need: ['mom'], points: [
      { id: 'mom', who: MOM, label: '說話', steps: [] },
      { id: 'desk', at: [39, 9], on: [39, 8, DESK], label: '看桌子', again: true, quiet: true, steps: [say('c1-02-desk', mom('桌上別動。'))] },
      ...YARD,
    ] },
    { do: 'pose', who: MOM, pose: 'stand', face: 'e' },
    say('c1-02-a',
      yu('他們是誰？'),
      mom('我沒見過他們。'),
      yu('那為什麼要倒茶？'),
      mom('涼了，要換。'),
      yu('可是他們又不會喝。'),
      mom('手伸出來。這麼冰。'),
      act('（她用圍裙包住他的手，搓了兩下。提起竹籃前，把桌上的硯盒往裡面推了推。）')),
    { do: 'move', who: MOM, stops: [[38, 11], [24, 11], [23, 18], [34, 19]], speed: 3.6, leave: true },
    float(YU, '……娘推了一下那個盒子。'),
    goal('找找看，娘藏了什麼'),
    { do: 'points', need: ['ink', 'box', 'pack'], points: [
      { id: 'ink', at: [39, 9], on: [39, 8, DESK], label: '看硯台', steps: [say('c1-02-ink', act('側面刻著兩個字：青硯。'), yu('青硯。……是店的名字。'))] },
      { id: 'box', at: [39, 9], on: [39, 8, DESK], label: '看硯盒', after: ['ink'], steps: [
        say('c1-02-box', act('盒底敲起來空空的。')),
        { do: 'press', label: '按住，往外推', hold: 1.1 },
        sound('paper'),
        // 紙從硯盒掉出來，馬上看：不管藥包先看後看，玩家都知道圖是從哪裡來的
        { do: 'thing', show: ['sheet'] },
        { do: 'wait', seconds: 0.9 },
        { do: 'picture', picture: KEEPSAKES.chart.picture! },
        { do: 'thing', hide: ['sheet'] },
        { do: 'gain', keepsake: 'chart' },
        { do: 'when', is: { c1_saw_pack: '是' }, then: [], else: [float(YU, '還有一包。')] },
      ] },
      { id: 'pack', at: [40, 9], on: [40, 8, DESK], label: '看藥包', steps: [{ do: 'flag', set: { c1_saw_pack: '是' } }, say('c1-02-pack', act('折得方方正正，一個角塞進另一個角裡。'), yu('我折就會散。'))] },
      { ...EMPTY, after: ['box'] },
      ...YARD,
    ] },
    goal('照著圖，試一次'), // 補
    { do: 'fence', fences: [{ zone: STAIR_MOUTH, who: YU, text: '先試一次。一次就好。' }] },
    { do: 'points', need: ['practice'], points: [{ id: 'practice', at: [46, 12], label: '抽出竹竿', steps: [] }, EMPTY, ...YARD] },
    { do: 'move', who: YU, stops: [[46, 12]], wait: true, face: 'e' },
    goal(''),
    { do: 'camera', view: { look: [46, 12], dist: 21, seconds: 1 } },
    { do: 'stance', hint: '第一格：兩腳站穩。　放開按鍵，別動', touch: '第一格：兩腳站穩。　手指放開，別動', seconds: 2, moved: '動了。重來。' },
    { do: 'drill',
      rounds: [
        { tell: '竹竿晃過來了。', foe: 'swing', defend: { text: '叩。擋住了。' }, attack: { text: '額頭先到。', bump: true } },
        { tell: '竹竿晃過去，停在遠處。', foe: 'away', defend: { text: '竹竿沒有來。手好酸。' }, attack: { text: '踏前一步，打中了。' } },
        { tell: '竹竿又晃過來了。', foe: 'swing', defend: { text: '叩。' }, attack: { text: '額頭先到。', bump: true, again: '又是額頭。' } },
        { tell: '竹竿晃過去，轉了一圈。', foe: 'spin', defend: { text: '竹竿自己停了。不算。', redo: true }, attack: { text: '啪！竹竿掉下來了。' } },
      ],
      spill: [
        sound('spill'),
        { do: 'put', who: YU, at: [45, 12], face: 'e' }, { do: 'pose', who: YU, pose: 'sit' },
        { do: 'thing', hide: ['tray'], show: ['tray-over', 'leaves-1', 'leaves-2', 'leaves-3'] },
        { do: 'flag', set: { c1_spilled: '是' } },
        { do: 'wait', seconds: 1.5 },
        { do: 'put', who: YU, at: [46, 12], face: 'e' }, { do: 'pose', who: YU, pose: 'stand' },
      ],
      clean: [{ do: 'flag', set: { c1_spilled: '否' } }] },
    { do: 'thing', hide: ['pole'], show: ['pole-down'] },
    sound('knock'),
    { do: 'camera', view: { seconds: 1 } },
    // 沒撞到的人也要撿茶葉：竹竿停在竹篩前面一寸，鬆一口氣，它又滾了半圈
    { do: 'when', is: { c1_spilled: '否' }, then: [
      { do: 'wait', seconds: 0.4 },
      float(YU, '好險。'),
      { do: 'wait', seconds: 1.5 },
      { do: 'thing', hide: ['pole-down'], show: ['pole-rolled'] },
      sound('knock'),
      { do: 'wait', seconds: 0.35 },
      sound('spill'),
      { do: 'thing', hide: ['tray'], show: ['tray-over', 'leaves-1', 'leaves-2', 'leaves-3'] },
      { do: 'pose', who: YU, pose: 'stand', face: 'w' },
      { do: 'wait', seconds: 1.1 },
    ] },
    goal('把茶葉撿起來'), // 補
    { do: 'points', need: ['t1', 't2', 't3'], count: 'leaf', tally: { 1: [float(YU, '一片、兩片……算了，一把。')] }, points: [
      ...([[41, 13], [42, 11], [45, 13]] as Pt[]).map((at, i): Point => ({ id: `t${i + 1}`, at, label: '撿茶葉', steps: [sound('rustle'), { do: 'thing', hide: [`leaves-${i + 1}`] }] })),
      EMPTY,
    ] },
    // 茶葉放回篩子裡，擺回原位
    { do: 'thing', hide: ['tray-over'], show: ['tray'] },
    goal(''),
    { do: 'put', who: CH, at: [32, 7], face: 'e' },
    { do: 'move', who: CH, stops: [[35, 7]], face: 's' },
    { do: 'camera', view: { look: [40, 10], dist: 26, seconds: 1 } },
    { do: 'wait', seconds: 1.1 },
    say('c1-02-b',
      act('（籬笆外冒出一頂歪掉的玉冠。有人在踮腳。）'),
      ch('你剛才打輸一根竹竿。', '得意', { c1_spilled: '是' }),
      ch('打贏一根竹竿，有什麼了不起。', '得意', { c1_spilled: '否' }),
      yu('它先動手的。')),
  ],
}

/* ------------------------------------------------ 1-3　第一筆 */

const race: ActDef = {
  id: 'c1-03', title: '籬笆外', map: 'wuling-town', tone: 'qing', seamless: true, run: true,
  hero: { who: YU, at: [46, 12], face: 'w' }, cast: [{ who: CH, at: [35, 7], face: 's' }],
  things: [{ id: 'inkbox', kind: 'inkbox', at: [39, 8] }, { id: 'pack', kind: 'pack', at: [40, 8] }, { id: 'shoes', kind: 'shoes', at: [43, 8] }, { id: 'pole-down', kind: 'pole-down', at: [46, 13], hidden: true }, { id: 'pole-rolled', kind: 'pole-down', at: [44, 13], hidden: true }, { id: 'tray', kind: 'tray', at: [43, 13] }],
  steps: [
    { do: 'when', is: { c1_spilled: '是' }, then: [{ do: 'thing', show: ['pole-down'] }], else: [{ do: 'thing', show: ['pole-rolled'] }] },
    goal('去籬笆那邊'),
    { do: 'camera', view: { seconds: 0.8 } },
    { do: 'fence', fences: [{ zone: STAIR_MOUTH, who: CH, text: '喂！我站很久了！' }] },
    { do: 'points', need: ['ch'], points: [
      { id: 'ch', at: [35, 9], on: [35, 7, 2.1], label: '說話', steps: [{ do: 'pose', who: YU, pose: 'stand', face: 'n' }] },
      { id: 'desk', at: [39, 9], on: [39, 8, DESK], label: '看硯盒', again: true, quiet: true, steps: [float(CH, '喂！我站很久了！')] },
    ] },
    say('c1-03-a',
      yu('我以後要當天下第一！', '認真'),
      ch('不行，那個位子我訂了。'),
      yu('你什麼時候訂的？'),
      ch('昨天。你怎麼不早說。'),
      yu('……那第二是誰？'),
      ch('打完就知道。先說好，輸的不准哭。')),
    goal('跑到竹林'),
    float(CH, '比誰先到竹林！數到三——三！'),
    { do: 'hint', text: '按住 Shift　跑', touch: '點右下角的「跑」', stick: '推到底　跑', until: 'run' },
    { do: 'fence', fences: [{ zone: [[38, 26], [4, 2]], who: CH, text: '這邊！' }] },
    { do: 'race', who: CH, route: [[35, 7], [32, 7], [32, 10], [25, 11], [23, 12], [23, 17], [18, 19], [8, 19]], calls: [[23, 12], [18, 19]], shout: '這邊！', until: [[8, 16], [4, 7]] },
  ],
}

const bout: ActDef = {
  id: 'c1-03b', title: '第一筆', map: 'wuling-bamboo', tone: 'grove', run: true,
  hero: { who: YU, at: [58, 19], face: 's' }, cast: [{ who: CH, at: [58, 22], face: 's' }],
  things: [{ id: 'doors', kind: 'doors', at: [30, 21] }],
  steps: [
    goal('跑到竹林'),
    { do: 'fence', fences: [
      { zone: [[56, 18], [5, 1]], who: YU, text: '他會說我怕了。' },
      { zone: [[8, 25], [8, 1]], who: YU, text: '先打完。' },
      { zone: [[29, 20], [3, 2]], who: CH, text: '我家的門，不能推。瓦會掉。' },
    ] },
    { do: 'race', who: CH, route: [[58, 19], [58, 33], [40, 33], [35, 30], [33, 27]], calls: [[58, 33], [40, 33]], shout: '這邊！', until: [[23, 23], [16, 12]], ahead: '我讓你的。', behind: '我等到打瞌睡了。' },
    goal('分出勝負'),
    { do: 'camera', view: { shot: 'battle', look: [30, 27], dist: 23, seconds: 1.4 } },
    { do: 'move', who: CH, stops: [[33, 27]], speed: 5, face: 'w' },
    { do: 'move', who: YU, stops: [[27, 28], [27, 27]], wait: true, face: 'e' },
    { do: 'move', who: CH, stops: [[33, 27]], wait: true, face: 'w' },
    { do: 'duel', foe: CH, won: { c1_first_result: '贏' }, lost: { c1_first_result: '輸' } },
  ],
}

const [WON, LOST]: Flags[] = [{ c1_first_result: '贏' }, { c1_first_result: '輸' }]
const whistle: ActDef = {
  id: 'c1-03c', title: '竹哨', map: 'wuling-bamboo', tone: 'grove', seamless: true, run: true,
  hero: { who: YU, at: [27, 27], face: 'e' }, cast: [{ who: CH, at: [33, 27], face: 'w' }],
  things: [{ id: 'doors', kind: 'doors', at: [30, 21] }, { id: 'twig-leaf', kind: 'twig-leaf', at: [28, 21], hidden: true }, { id: 'twig-bare', kind: 'twig-bare', at: [28, 21], hidden: true }, { id: 'split', kind: 'split', at: [29, 23], hidden: true }],
  steps: [
    goal(''),
    { do: 'fence', fences: [
      { zone: [[56, 18], [5, 1]], who: YU, text: '他會說我怕了。' },
      { zone: [[8, 25], [8, 1]], who: YU, text: '先打完。' },
      { zone: [[29, 20], [3, 2]], who: CH, text: '我家的門，不能推。瓦會掉。' },
    ] },
    // 從比武的鏡頭推近，坐著翻冊子的人才看得到臉；對準兩人中間偏左，左邊的阿歸才不會被半身像蓋住
    { do: 'camera', view: { shot: 'battle', look: [29.25, 27], dist: 16, seconds: 1.2 } },
    { do: 'when', is: WON, then: [{ do: 'pose', who: CH, pose: 'sit' }] },
    say('c1-03-b',
      act('（程不讓坐在地上，翻開大冊子。）', undefined, WON),
      act('（程不讓翻開大冊子，字寫得比臉還大。）', undefined, LOST)),
    { do: 'when', is: WON, then: [{ do: 'page', image: 'big-book-win' }], else: [{ do: 'page', image: 'big-book-lose' }] },
    sound('paper'),
    say('c1-03-b2',
      ch('第一筆，余歸勝。就這一次！', '不服', WON),
      ch('第一筆，程不讓勝！記上！', '得意', LOST),
      yu('我沒有哭。是風吹的。', '認真', LOST),
      ch('沒哭，也記上！', undefined, LOST)),
    // 說「旁邊寫」的時候，字才出現在旁邊那頁
    { do: 'when', is: WON, then: [{ do: 'page', image: 'big-book-win', aside: '風很大。' }], else: [{ do: 'page', image: 'big-book-lose', aside: '今天沒有風，不能賴。' }] },
    say('c1-03-b3',
      ch('……旁邊寫：風很大。', undefined, WON),
      yu('沒有風啊。', undefined, WON),
      ch('等一下就有了！', undefined, WON),
      ch('旁邊寫：今天沒有風，不能賴。', undefined, LOST)),
    { do: 'page' },
    { do: 'pose', who: CH, pose: 'stand' },
    { do: 'camera', view: { look: [30, 24], dist: 24, seconds: 1.2 } },
    goal('把竹枝插進最左邊的小洞'), // 補
    // 站開一點，他說話時才不會蓋住小洞
    { do: 'move', who: CH, stops: [[34, 24]], speed: 3, face: 'w' },
    { do: 'points', need: ['twig'], points: [
      { id: 'twig', at: [28, 22], on: [28, 21.7, 1.9], label: '插竹枝', steps: [
        { do: 'pose', who: YU, pose: 'stand', face: 'n' },
        sound('knock'),
        { do: 'when', is: WON, then: [{ do: 'thing', show: ['twig-leaf'] }], else: [{ do: 'thing', show: ['twig-bare'] }] },
        { do: 'when', is: WON, then: [float(CH, '贏一場插一根！這排洞，我要先插滿！')], else: [float(CH, '這根算我的！你插，我看著！')] },
      ] },
      { id: 'ch', who: CH, label: '說話', again: true, quiet: true, steps: [say('c1-03-ch', ch('插啊。洞又不會咬你。'))] },
    ] },
    goal(''),
    { do: 'wait', seconds: 0.6 },
    { do: 'pose', who: YU, pose: 'stand', face: 'e' },
    say('c1-03-c',
      yu('村口那十一座墳，你知道是誰的嗎？'),
      ch('……霧嶺程家第九代，程不讓！', '心虛'),
      yu('我不是問你的名字。我問他們的。'),
      ch('我先說！先說先贏！')),
    sound('wind'),
    say('c1-03-wind', act('（風穿過門縫。門後面嗚了一聲，拖得很長。）')),
    { do: 'wait', seconds: 1 },
    { do: 'thing', show: ['split'] },
    sound('knock'),
    goal('撿起掉下來的竹子'),
    { do: 'points', need: ['split'], points: [{ id: 'split', at: [29, 23], label: '撿起裂開的竹子', steps: [{ do: 'thing', hide: ['split'] }] }] },
    goal(''),
    { do: 'press', label: '吹' },
    sound('whistle'),
    say('c1-03-blow', act('（嗶！程不讓跳了起來。）')),
    say('c1-03-d', ch('我沒有嚇到！你、你再吹一次！', '不服')),
    { do: 'press', label: '再吹一次' },
    sound('whistle'),
    { do: 'wait', seconds: 0.9 },
    say('c1-03-d2',
      ch('以後你吹這個，我就來打。不准賴。'),
      yu('好。')),
    // 先安靜一下，再把東西看清楚，才慢慢變黑
    { do: 'wait', seconds: 1.8 },
    { do: 'gain', keepsake: 'whistle' },
    { do: 'flag', set: { c1_whistle: '有' } },
    { do: 'wait', seconds: 5 },
  ],
}

export const CHILDHOOD: ActDef[] = [follow, graves, inkbox, race, bout, whistle]

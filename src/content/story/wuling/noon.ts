import type { ActDef, Fence, Flags, Line, Option, Point, Step } from '../../acts/index.ts'

/**
 * 1-6　八戶，連同支線「少一顆珠」。上午到中午，整張鎮上圖自由走，三家不分先後。
 * 對白照規格 03-day.md，村民的閒話照 05-villagers.md 的「白天」，逐字。規格沒寫而補的，後面註明「補」。
 *
 * 做過的事全部記在旗標裡，每問到一件就 keep：中途離開，回來時從墳前開始，但不用重問。
 */

const say = (id: string, ...lines: Line[]): Step => ({ do: 'say', passage: { id, lines } })
const said = (speaker: string | null) => (text: string, face?: string): Line => ({ speaker, text, ...(face ? { face } : {}) })
const [act, yu, mom, luo, ma, dou, bo, cai] = [null, 'yu', 'mom', 'luo', 'ma', 'dou', 'bo', 'cai'].map(said)
const float = (who: string, text: string): Step => ({ do: 'float', who, text })
const goal = (text: string): Step => ({ do: 'goal', text })
const sound = (id: string): Step => ({ do: 'sound', id })
const wait = (seconds: number): Step => ({ do: 'wait', seconds })
const flag = (set: Flags): Step => ({ do: 'flag', set })
const when = (is: Flags, then: Step[], other?: Step[]): Step => ({ do: 'when', is, then, ...(other ? { else: other } : {}) })
const KEEP: Step = { do: 'keep' }

/* ------------------------------------------------ 其他五戶 */

/** 八戶都問過，之後會多一段笑話。 */
const ALL: Flags = Object.fromEntries(['luo', 'ma', 'cai', 'fang', 'he', 'xu', 'ding', 'wen'].map((who) => [`c1_day_${who}`, '有']))
const asked = (who: string): Step[] => [flag({ [`c1_day_${who}`]: '有' }), when(ALL, [flag({ c1_asked_all: '是' })])]
/** 第一次說 first，之後說 again。near 是程伯請人認契約以後，要先說的那一句。 */
const talk = (who: string, first: [string, string][], again: string, near?: string): Point => {
  const usual = when({ [`c1_day_${who}`]: '有' }, [float(who, again)], [...asked(who), { do: 'chat', lines: first }])
  return {
    id: who, who, label: '說話', again: true, quiet: true,
    steps: near ? [when({ c1_sheets: '有', [`c1_near_${who}`]: '' }, [flag({ [`c1_near_${who}`]: '有' }), ...asked(who), { do: 'chat', lines: [[who, near]] }], [usual])] : [usual],
  }
}

const NEIGHBOURS: Point[] = [
  talk('xu', [['xu', '我老了，我什麼都沒說。丁二嫂愛聽人家牆腳，問她去。'], ['yu', '她聽到什麼？'], ['xu', '聽到我打呼。']], '太陽都走了，你還在走。', '老溫年輕的時候，採茶要拿繩子綁腰。'),
  talk('ding', [['ding', '小三，進來！別跟……別跟他玩！'], ['yu', '我不會偷雞。'], ['ding', '我知道！溫老爹整晚不睡，去問他！小四，鞋子穿好！']], '小四，不要學他走路！', '方大那塊向西，下午雞都不肯去！'),
  { ...talk('wen', [['wen', '我種的那塊陡，綁了十幾年繩子。腿壞了，耳朵還好。'], ['wen', '昨晚一更，有人往墳那邊走。村裡沒有這種腳步。'], ['yu', '是我嗎？'], ['wen', '不是，你右腳重。後面羅嬸的算盤太吵，我就聽漏了。'], ['wen', '要問，問羅嬸去。']], '慢慢走，石階滑。'), who: undefined, at: [14, 8], on: [14, 7, 1.6] },
  talk('fang', [['fang', '何師傅有三把鏟子。三把！我連一頂斗笠都沒有！'], ['yu', '你為什麼不自己去？'], ['fang', '我這塊向西，天天曬到頭昏，走不動！']], '我家屋頂，就是那塊地蓋起來的。'),
  talk('he', [['he', '三把都在，土是乾的。你自己摸。'], ['yu', '乾的。'], ['he', '許阿公坐得高，誰走過都看見。嘴比我的竹簍還密。']], '竹簍編到一半，手不能停。', '隔壁蔡順？雨一來，他在田裡撈鞋。'),
  talk('cai', [['cai', '別看我。靠溪那塊，一下雨就淹，我種怕了。草鞋要不要？'], ['cai', '方大丟一頂斗笠，看誰都像賊。我賣他新的，他又嫌貴！']], '買針線嗎？'),
]
const wen = NEIGHBOURS.find((p) => p.id === 'wen')!
wen.steps = [flag({ c1_wen_heard: '有' }), ...wen.steps]

/* ------------------------------------------------ 甲　羅嬸：半口鍋 */

const beadTaken: Step[] = [flag({ c1_bead: '進行中' }), KEEP, float('luo', '珠子找到沒有？')]
const LUO: Step[] = [
  when({ c1_wok: '' }, [
    say('c1-06-a', luo('要問？行！昨晚還欠我半口鍋，先刷！'), yu('我現在是賊，妳還叫我刷鍋？'), luo('賊刷的鍋，也是乾淨的。')),
    { do: 'move', who: 'yu', stops: [[32, 36]], wait: true, face: 'n' },
    { do: 'pose', who: 'yu', pose: 'crouch' },
    { do: 'put', who: 'cai', at: [23, 39], face: 'e' },
    { do: 'scrub', turns: 3, at: { 2: [{ do: 'move', who: 'cai', stops: [[31, 38]], speed: 4.5, wait: true, face: 'n' }, say('c1-06-cai', cai('被人當賊，還替人刷鍋？你傻啊。'), yu('鍋本來就髒。')), { do: 'move', who: 'cai', stops: [[28, 38]], face: 's' }] } },
    { do: 'pose', who: 'yu', pose: 'stand' },
    flag({ c1_wok: '有' }), KEEP,
    float('yu', '刷好了。'), // 補
  ], [when({ c1_fact_field: '' }, [
    say('c1-06-b',
      yu('甕裡那些紙，是什麼？', '認真'), luo('田！程家的田。人沒了，官府要收，一分都不留。'),
      luo('就剩不讓一個。他那幾天下山看病，撿回一條命。'), luo('八戶一人扛一塊，白紙黑字，等他長大連本帶利還！'),
      yu('他十九歲了。', '認真'), act('（算盤聲停了。）'),
      luo('……這話輪不到你去說。這筆帳是我們八戶的。'), yu('那輪到誰？', '認真')),
    flag({ c1_fact_field: '有' }), KEEP, sound('paper'),
  ], [
    when({ c1_day_luo: '' }, [...asked('luo'), float('luo', '全村誰最缺錢？麻叔！算盤一打就知道！')]),
    when({ c1_bead: '' }, [
      when({ c1_bead_asked: '' }, [say('c1-06-bead', luo('你反正要挨家問，順便問我的算盤珠。少一顆。'), yu('妳不是說我是賊？'), luo('所以才找你。賊找東西快。')), flag({ c1_bead_asked: '有' })]),
      { do: 'choose', ask: '幫羅嬸找算盤珠？', options: [{ text: '去找', steps: beadTaken }, { text: '先查甕的事', steps: [] }] },
    ], [when({ c1_bead: '進行中' }, [when({ got_bead: '有' }, [
      { do: 'press', label: '裝回算盤' },
      say('c1-06-bead-back',
        act('（羅嬸的手按住了算盤。）'),
        luo('別裝！收著就好，又不跟你算錢。'), luo('少一顆，每次都會少算十文。'), luo('有幾家，本來就該少。你那筆不算，我用手算的。'),
        yu('那妳記的時辰，也會少嗎？', '認真'), luo('錢我會少算，時辰不會。')),
      when({ c1_bead_way: '竹哨' }, [flag({ c1_bead: '竹哨' })], [flag({ c1_bead: '答應' })]), flag({ c1_bead_back: '有' }), KEEP,
    ], [float('luo', '珠子找到沒有？')])], [float('luo', '看什麼？去問！')])]), // 補
  ])]),
]

/* ------------------------------------------------ 井邊的豆子 */

const pay = (way: string, more: Flags, ...lines: Line[]): Step[] => [say(`c1-06-bead-${way === '竹哨' ? 'a' : 'b'}`, ...lines), flag({ c1_bead_way: way, ...more }), { do: 'gain', keepsake: 'bead' }, KEEP]
const DOU: Step[] = [when({ c1_bead: '進行中', got_bead: '' }, [
  when({ c1_dart: '' }, [say('c1-06-dart', dou('別靠近。這是暗器。'), yu('這是羅嬸的算盤珠。'), dou('大俠的暗器，看起來都像別的東西。'), yu('……有道理。')), flag({ c1_dart: '有' })]),
  { do: 'choose', ask: '拿什麼換？', options: [
    { text: '出三文錢買', again: true, steps: [say('c1-06-bead-1', dou('你哪有錢？你欠羅嬸一百二十文。'))] },
    { text: '說這是別人的', again: true, steps: [say('c1-06-bead-2', dou('我是撿的，不是拿的。跟你一樣。'))] },
    { text: '把竹哨給他', steps: pay('竹哨', { got_whistle: '', c1_whistle: '給豆子' }, dou('是給我？還是我長大要還？'), yu('給的。'), dou('給我了，那你自己想吹怎麼辦？'), yu('你吹大聲一點，我就聽得到。')) },
    { text: '答應帶他進城', steps: pay('答應', {}, yu('等我當了第一，帶你進城。'), dou('那是哪一天？是明天嗎？'), yu('……我還沒算過。'), dou('那我今天穿鞋子睡！比較快！')) },
  ] },
], [when({ c1_promise_teach: '有' }, [{ do: 'chat', lines: [['dou', '現在教嗎？'], ['yu', '要教就好好教。今天不行。']] }], [float('dou', '羅嬸在罵鍋子，我爹在找豬，程伯在曬紙。')])])]

/* ------------------------------------------------ 乙　麻叔：跑掉的豬 */

/** 豬停在一個地方；走近了，牠就跑到下一處。 */
const flee = (near: [number, number], to: [number, number][]): Step[] => [
  { do: 'points', need: [], until: [[near[0] - 2, near[1] - 2], [5, 5]], points: [], nudge: { seconds: 12, hints: [{ when: {}, steps: [float('dou', '牠在那邊！')] }] } },
  sound('pig'), { do: 'move', who: 'pig', stops: to, speed: 7.5, face: 'w' },
]
const dice = [[50, 32], [51, 33], [49, 33]] as [number, number][]
const MA: Step[] = [
  when({ c1_pig: '' }, [
    say('c1-06-c', ma('那個……第一啊，你手上有空沒有？豬跑了。小事，小事。'), yu('好。哪一隻？'), ma('就……跑得比較快的那隻。')),
    goal('抓住那隻跑得比較快的豬'), // 補
    { do: 'put', who: 'pig', at: [47, 41], face: 'w' }, sound('pig'),
    ...flee([47, 41], [[28, 41]]), ...flee([28, 41], [[30, 44]]),
    { do: 'put', who: 'dou', at: [33, 43], face: 'w' },
    { do: 'points', need: ['pig'], points: [{ id: 'pig', who: 'pig', label: '撲', steps: [] }] },
    float('yu', '一、二、三……撲！'),
    { do: 'pose', who: 'yu', pose: 'lunge' }, wait(0.5),
    { do: 'put', who: 'yu', at: [30, 45], face: 's' }, { do: 'pose', who: 'yu', pose: 'sit' }, sound('spill'),
    { do: 'put', who: 'pig', at: [31, 45], face: 'w' }, sound('pig'), wait(1),
    say('c1-06-ditch', dou('第一哥，你跌進去的那招叫什麼？'), yu('……還沒取名字。')),
    { do: 'press', label: '爬上來' },
    { do: 'put', who: 'yu', at: [31, 43], face: 'e' }, { do: 'pose', who: 'yu', pose: 'stand' },
    { do: 'put', who: 'pig', at: [30, 43], face: 'e' },
    say('c1-06-d',
      act('（豆子壓低聲音。）'), // 補：規格寫在名字後面的「小聲」
      dou('我跟你說一件事，你要教我第一式。'), yu('好。'), dou('我爹昨天晚上偷偷出門。我有跟。'), yu('還看到什麼？', '認真'),
      act('（豆子搖頭，搖得很快。）'), dou('……小事。')),
    flag({ c1_promise_teach: '有', c1_pig: '有' }), KEEP,
    { do: 'move', who: 'dou', stops: [[44, 41]], speed: 5, face: 's' },
    { do: 'move', who: 'pig', stops: [[47, 41], [50, 33]], speed: 6 },
    goal('把豬還給麻叔，再問清楚'), // 補
  ], [when({ c1_fact_open: '' }, [
    say('c1-06-e', yu('你昨晚出過門。', '認真'), ma('沒有沒有。我，我一覺睡到天亮。'), ma('再說那甕半夜就開著了，哪輪得到我……小事。茶呢？')),
    { do: 'choose', ask: '要問他哪一句？', options: [
      { text: '你家就在墳旁邊，沒聽見有人挖土？', again: true, steps: [say('c1-06-e1', ma('我打呼。我打呼比挖土大聲。'))] },
      { text: '你睡到天亮，怎麼知道半夜就開了？', right: true, steps: [] },
      { text: '豬是你自己放出來的吧？', again: true, steps: [say('c1-06-e2', ma('冤枉！那隻豬……比我聰明。'))] },
    ] },
    { do: 'thing', show: ['die-0', 'die-1', 'die-2'] }, sound('knock'),
    say('c1-06-e3', act('（他手上的骰子掉了一地。）'), ma('……我是去拿我那張紙的。田賣了，債就，債就清了。'), ma('我到的時候已經開了。真的。紙散了一地，我就跑了。')),
    { do: 'points', need: ['die-0', 'die-1', 'die-2'], points: dice.map((at, i): Point => ({ id: `die-${i}`, at, label: '撿骰子', steps: [sound('cup'), { do: 'thing', hide: [`die-${i}`] }] })) },
    say('c1-06-e4', act('（麻叔不看他。）'), ma('你，你別說出去。那個……酒，我請。'), yu('我還沒想好。', '認真')),
    flag({ c1_fact_open: '有' }), KEEP, sound('paper'), goal('去問羅嬸、麻叔、程伯'),
  ], [...asked('ma'), float('ma', '蔡順天天往外跑，天天。誰知道他……哎，我隨便說的。')])]),
]

/* ------------------------------------------------ 丙　程伯：八張紙 */

const RETHINK = '……再想想。去問問他們，也好。'
/** 認一張糊掉名字的契約。認出來才輪到下一張；可以先離開去問。 */
const sheet = (n: number, clause: string, names: string[], right: string): Step => when({ c1_sheet: n === 1 ? '' : String(n - 1), c1_away: '' }, [
  { do: 'page', image: 'contract-wet', aside: clause }, sound('paper'),
  { do: 'choose', ask: `「${clause}」　是誰家的？`, options: [
    ...names.map((name): Option => (name === right
      ? { text: name, right: true, steps: [flag({ c1_sheet: String(n) }), KEEP] }
      : { text: name, again: true, steps: [say(`c1-06-wrong-${n}`, bo(RETHINK))] })),
    { text: '先去問問他們', steps: [flag({ c1_away: '有' })] }, // 補
  ] },
  { do: 'page' },
])
const BO: Step[] = [
  when({ c1_sheets: '' }, [
    say('c1-06-f', bo('紙濕了……曬曬就好。'), yu('我幫你。'), bo('……三張，名字糊了。我這眼睛，看不出是誰家的。'), bo('不急……太陽還高。你慢慢看。')),
    flag({ c1_sheets: '有' }), KEEP,
  ]),
  flag({ c1_away: '' }),
  sheet(1, '……靠溪，雨大會淹……', ['何師傅', '羅嬸', '蔡順'], '蔡順'),
  sheet(2, '……坡陡，須繫繩……', ['許阿公', '溫老爹', '丁二嫂'], '溫老爹'),
  sheet(3, '……向西，午後無蔭……', ['方大', '麻叔', '何師傅'], '方大'),
  when({ c1_sheet: '3', c1_fact_graves: '' }, [
    say('c1-06-g',
      yu('……六、七、八。八張，一張也沒少。', '認真'), act('（程伯把裝紙的布包翻過來，抖了又抖。什麼也沒掉出來。）'), bo('……沒事。'),
      act('（阿歸的手按著胸口。）'), yu('程伯，我——', '認真'), bo('……不急。你先問你要問的。')),
    { do: 'choose', ask: '問程伯', options: [
      { text: '墳裡是誰？', again: true, once: true, steps: [say('c1-06-g1', bo('程家……十一口。一個一個，是我收的。'), yu('那不讓呢？', '認真'), bo('……他那幾天，不在山上。粥要滾了。')), flag({ c1_fact_graves: '有' }), KEEP] },
      { text: '為什麼不告訴他田的事？', again: true, once: true, steps: [say('c1-06-g2', bo('……兇手沒抓到。我不敢。'), bo('他一出頭，人家就知道，我們家還有人。'))] },
      { text: '他們叫什麼名字？', again: true, once: true, steps: [say('c1-06-g3', bo('……我都記得。現在還不能刻。'), yu('那你先記好。我會來問。', '認真'))] },
      { text: '就問到這裡', when: { c1_fact_graves: '有' }, steps: [] }, // 補
    ] },
    sound('paper'),
  ], [when({ c1_sheet: '3' }, [float('bo', '……不急。')])]), // 補
]

/* ------------------------------------------------ 整張圖 */

const MOM: Step[] = [when({ c1_day_mom: '' }, [say('c1-06-mom', mom('飯在鍋裡。'), yu('他們說我是賊。', '認真'), mom('你是嗎？'), yu('不是。', '認真'), mom('那就去說。')), flag({ c1_day_mom: '有' })], [float('mom', '飯在鍋裡。')])]
const main = (who: string, steps: Step[], when: Flags): Point => ({ id: `ask-${who}`, who, label: '說話', again: true, must: true, steps, when })
const side = (who: string, steps: Step[], when: Flags = {}): Point => ({ id: who, who, label: '說話', again: true, quiet: true, steps, when })
const EVERYONE: Point[] = [
  // 還沒問到的三家有亮點，問到以後就和別人一樣
  main('luo', LUO, { c1_fact_field: '' }), side('luo', LUO, { c1_fact_field: '有' }),
  main('ma', MA, { c1_fact_open: '' }), side('ma', MA, { c1_fact_open: '有' }),
  main('bo', BO, { c1_fact_graves: '' }), side('bo', BO, { c1_fact_graves: '有' }),
  side('dou', DOU), side('mom', MOM),
  side('cheng', [float('cheng', '查案？我也查。先查到的算贏。')], { c1_fact_field: '' }),
  side('cheng', [float('cheng', '他們看到我就不說話。……你也是。')], { c1_fact_field: '有' }),
  ...NEIGHBOURS,
]
const FACTS: Flags = { c1_fact_field: '有', c1_fact_open: '有', c1_fact_graves: '有' }
/** 往竹林的山徑口。 */
const EDGE: Fence = { zone: [[6, 14], [7, 10]], who: 'yu', text: '還沒問完。' }
const BRIDGE: Fence = { zone: [[73, 36], [5, 11]], who: 'yu', text: '今天又沒有要出門。' }
/** 三件都問到以後，再讓玩家走動幾秒才有動靜；重來時不必再等。 */
const roam = (seconds: number, done: Flags): Step => ({
  do: 'points', need: [], done, seconds, points: EVERYONE,
  nudge: { seconds: 120, hints: [
    { when: { c1_fact_field: '' }, steps: [float('luo', '這口鍋到底誰要刷！')] },
    { when: { c1_fact_open: '' }, steps: [sound('pig'), float('ma', '豬……')] }, // 補：規格是豬從路上跑過去
    { when: { c1_fact_graves: '' }, steps: [float('dou', '第一哥，紙要被風吹走了！')] },
  ] },
})

const eight: ActDef = {
  id: 'c1-06', title: '八戶', map: 'wuling-town', tone: 'qing', run: true,
  hero: { who: 'yu', at: [58, 38], face: 'w' },
  cast: [
    { who: 'dou', at: [44, 41], face: 's' }, { who: 'luo', at: [34, 37], face: 'n' }, { who: 'ma', at: [50, 32], face: 'n' },
    { who: 'bo', at: [51, 21], face: 's' }, { who: 'mom', at: [40, 10], face: 's' }, { who: 'cheng', at: [24, 37], face: 's' },
    { who: 'xu', at: [28, 8], face: 's' }, { who: 'ding', at: [31, 8], face: 's' }, { who: 'wen', at: [14, 6], unseen: true },
    { who: 'fang', at: [30, 18], face: 's' }, { who: 'he', at: [15, 36], face: 's' }, { who: 'cai', at: [28, 38], face: 's' },
    { who: 'pig', at: [47, 41], away: true },
  ],
  things: [{ id: 'sheets', kind: 'paper-tray', at: [53, 20] }, ...dice.map((at, i) => ({ id: `die-${i}`, kind: 'die', at, hidden: true }))],
  steps: [
    ...['mom', 'ding', 'dou', 'he'].map((who): Step => ({ do: 'pose', who, pose: 'busy' })),
    { do: 'fence', fences: [EDGE, BRIDGE] },
    when({ c1_noon: '' }, [
      goal('回村裡問清楚'), // 補
      // 從墳前走出來一定經過井邊
      { do: 'points', need: [], until: [[36, 34], [12, 12]], points: [] },
      { do: 'move', who: 'yu', stops: [[46, 41]], wait: true, face: 'w' },
      say('c1-06-0', dou('你是賊嗎？'), yu('不是。'), dou('那就不是！我問過了！'), dou('羅嬸在罵鍋子，我爹在找豬，程伯在曬紙。你先問誰？')),
      flag({ c1_noon: '有' }), KEEP,
    ]),
    { do: 'notes', notes: [
      { flag: 'c1_fact_field', name: '紙是什麼', text: '程家的田，八戶代管' },
      { flag: 'c1_fact_open', name: '誰先到過', text: '麻叔到的時候，甕已經開了' },
      { flag: 'c1_fact_graves', name: '墳裡是誰', text: '程家，十一口' },
    ] },
    when(FACTS, [], [goal('去問羅嬸、麻叔、程伯'), roam(0, FACTS)]),
    when({ c1_gate_open: '' }, [
      // 他還不知道要等誰來，但不能空著沒事做，也不能再說沒問完
      goal('在村裡走走'), // 補
      { do: 'fence', fences: [{ ...EDGE, text: '……再走走。' }, BRIDGE] }, // 補
      roam(10, {}),
      goal(''),
      sound('bark'), wait(0.9),
      { do: 'come', who: 'cai', speed: 7.5 },
      say('c1-06-end', cai('第一！程家老宅那邊，鎖開了！'), cai('我沒進去。我是賣針線的，不賣命。')),
      flag({ c1_gate_open: '有' }), KEEP,
    ]),
    { do: 'notes', notes: [] },
    { do: 'fence', fences: [BRIDGE] },
    goal('去程家老宅看看'), // 補
    { do: 'points', need: [], until: [[6, 17], [4, 5]], points: EVERYONE },
    goal(''),
    wait(0.6),
  ],
}

/** 支線還沒做完就回來的人，1-8 開始前先把它做完。 */
export const ERRAND: Point[] = [
  main('dou', [...DOU, when({ got_bead: '有' }, [goal('把算盤珠還給羅嬸')])], { got_bead: '' }), side('dou', DOU, { got_bead: '有' }), main('luo', LUO, { got_bead: '有' }), side('luo', LUO, { got_bead: '' }),
]
export const NOON: ActDef[] = [eight]

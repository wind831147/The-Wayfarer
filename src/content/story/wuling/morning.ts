import type { ActDef, Fence, Line, PictureDef, Point, Stand, Step } from '../../acts/index.ts'
import type { Pt } from '../../maps/index.ts'
import { letter } from '../keepsakes.ts'

/**
 * 1-5　甕開了。十八歲，九月初九清晨。對白照規格 03-day.md，村民的閒話照 05-villagers.md 的「清晨」，逐字。
 * 規格沒寫、為了讓玩家知道要做什麼而補的，後面註明「補」。
 */

const say = (id: string, ...lines: Line[]): Step => ({ do: 'say', passage: { id, lines } })
const said = (speaker: string | null) => (text: string, face?: string): Line => ({ speaker, text, ...(face ? { face } : {}) })
const [act, yu, mom, luo, cheng, ding, fang, bo] = [null, 'yu', 'mom', 'luo', 'cheng', 'ding', 'fang', 'boPick'].map(said)
const float = (who: string, text: string): Step => ({ do: 'float', who, text })
const goal = (text: string): Step => ({ do: 'goal', text })
const sound = (id: string): Step => ({ do: 'sound', id })
const wait = (seconds: number): Step => ({ do: 'wait', seconds })

/** 走過去說話。第一次說 first，之後都說 again；聊過的記在旗標裡，重來也不會再講一次長的。 */
const talk = (who: string, first: [string, string][], again: string): Point => ({
  id: who, who, label: '說話', again: true, quiet: true,
  steps: [{ do: 'when', is: { [`c1_met_${who}`]: '有' }, then: [float(who, again)], else: [{ do: 'flag', set: { [`c1_met_${who}`]: '有' } }, { do: 'chat', lines: first }] }],
})

/** 還沒換茶，哪裡都不去。 */
const ERRAND: Fence[] = [
  { zone: [[6, 14], [7, 10]], who: 'yu', text: '茶會涼。' },
  { zone: [[73, 36], [5, 11]], who: 'yu', text: '今天又沒有要出門。' },
]

const [LUO, CHENG, DOU]: Stand[] = [{ who: 'luo', at: [36, 37], face: 's' }, { who: 'cheng', at: [34, 38], face: 's' }, { who: 'dou', at: [44, 41], face: 's' }]

const errand: ActDef = {
  id: 'c1-05', title: '甕開了', map: 'wuling-town', tone: 'qing', run: true,
  hero: { who: 'yu', at: [42, 10], face: 'w' },
  cast: [
    { who: 'mom', at: [40, 10], face: 's' },
    { who: 'xu', at: [28, 8], face: 's' }, { who: 'ding', at: [31, 8], face: 's' },
    // 溫老爹只有聲音，從窗後傳出來
    { who: 'wen', at: [14, 6], unseen: true },
    { who: 'fang', at: [30, 18], face: 's' }, { who: 'bo', at: [51, 19], face: 's' },
    LUO, CHENG, DOU,
    { who: 'ma', at: [45, 36], face: 's' }, { who: 'he', at: [15, 36], face: 's' }, { who: 'cai', at: [18, 37], face: 's' },
  ],
  steps: [
    ...['mom', 'xu', 'ding', 'fang', 'bo', 'luo', 'dou', 'ma', 'he', 'cai'].map((who): Step => ({ do: 'pose', who, pose: 'busy' })),
    { do: 'fence', fences: ERRAND },
    { do: 'gain', keepsake: 'basket' },
    goal('去墳前換茶'),
    wait(1),
    say('c1-05-a', mom('十一只。別打破。'), yu('我從來沒打破過。'), mom('前年一只。去年兩只。'), yu('……今年還沒有。')),
    // 下石階底下一定會經過羅嬸
    { do: 'points', need: [], until: [[36, 30], [8, 4]], points: [
      { id: 'mom', who: 'mom', label: '說話', again: true, quiet: true, steps: [float('mom', '霧重。看路。')] },
      talk('xu', [['xu', '坐。太陽先照我們種的那塊，再來照我這個老頭。'], ['xu', '花生吃不吃？前年被偷剩的。'], ['yu', '……前年的？']], '我老得快，就是因為太陽先照我。'),
      talk('ding', [['ding', '小五！那是我們種來吃飯的，不是給你拔著玩的！'], ['ding', '第一，你小時候也一樣！']], '小三！放開那隻雞！'),
      { ...talk('wen', [['wen', '第一？今天走路比較重。'], ['yu', '有嗎？'], ['wen', '右腳。你娘該幫你做鞋了。']], '聽得出來，聽得出來。'), who: undefined, at: [14, 8], on: [14, 7, 1.6] },
      talk('fang', [['fang', '別踩別踩！這幾排輪我種，嫩的。'], ['yu', '我走邊邊。'], ['fang', '去年你扯掉多少嫩葉？自己說！'], ['yu', '三十七片。']], '前年那頂斗笠到現在還沒找到。曬死我了。'),
      talk('bo', [['bo', '前晚竹林裡很吵，不讓的粥都放涼了。……是風吧。'], ['yu', '是我。'], ['bo', '是風……這風，練得很勤。']], '去吧。茶要涼了。'),
    ] },
    { do: 'move', who: 'yu', stops: [[39, 36]], wait: true, face: 'w' },
    { do: 'pose', who: 'luo', pose: 'stand', face: 'e' },
    say('c1-05-b',
      luo('余第一！昨晚那口鍋，還剩半口沒刷！'), yu('刷到二更，是妳叫我回去的。'), luo('我叫你回去，沒叫鍋回去。'),
      act('（她看見他手上的竹籃，聲音忽然小了。）'),
      luo('……還差三天呢。'), yu('差三天什麼？'), luo('差三天，你就欠滿一年了！去挑水！')),
    { do: 'pose', who: 'luo', pose: 'busy', face: 's' },
    { do: 'points', need: [], until: [[49, 30], [6, 17]], points: [
      { id: 'post', at: [35, 37], on: [35, 35, 2.4], label: '看', quiet: true, steps: [say('c1-05-post', act('兩排刻痕，「歸」和「讓」。「讓」那一排，最上面一道比門楣還高。'), yu('他踮腳。'))] },
      { id: 'wok', at: [32, 36], on: [32, 35, 1.4], label: '看', quiet: true, steps: [say('c1-05-wok', act('鍋底刷得發亮，剩半口還是黑的。'), yu('剩下的這半口，比較焦。'))] },
      { id: 'cheng', who: 'cheng', label: '說話', quiet: true, steps: [say('c1-05-c', cheng('七十六比七十六。今天見分曉。'), yu('昨天你也這樣說。'), cheng('昨天風大，不算！'))] },
      { id: 'luo', who: 'luo', label: '說話', again: true, quiet: true, steps: [float('luo', '去挑水！')] },
      talk('dou', [['dou', '天下第一會飛嗎？'], ['yu', '書上說會。'], ['dou', '會飛還要穿鞋嗎？'], ['yu', '……下來的時候要。']], '那我先練下來。'),
      talk('ma', [['ma', '第一啊……酒，酒改天，改天。'], ['ma', '我家的田這兩天有人來看。小事。我，我得在家。']], '你忙你的。我看路，看路。'),
      talk('he', [['he', '竹根又鑽進我種的那塊。挖了十幾年，挖鈍三把鏟子。'], ['yu', '我幫你挖。'], ['he', '不用。上次你一幫，鏟柄斷了。']], '簍子要不要？便宜算你。'),
      talk('cai', [['cai', '第一，要帶什麼？針線、糖、梳子？我後天去驛上。'], ['yu', '驛上有馬嗎？'], ['cai', '有。你又買不起。'], ['cai', '上回有個客人好客氣，一根針也不買，光問程家老宅。']], '靠溪叫我種的那塊，不下雨還好，下雨就慘了。'),
    ] },
  ],
}

const FRONT: Pt[] = [[50, 36], [54, 36], [58, 36], [62, 36], [66, 36], [70, 36]]
const BACK: Pt[] = [[52, 31], [56, 31], [60, 31], [64, 31], [68, 31]]
const GRAVES = [...BACK, ...FRONT]
const HERE = (text: string): Step => ({ do: 'fence', fences: [{ zone: [[48, 28], [27, 17]], keep: true, who: 'yu', text }] })
/** 甕在兩排墳中間，旁邊是翻開的土。 */
const DUG = [{ id: 'soil', kind: 'dug-soil', at: [66, 33] as Pt }, { id: 'jar-lid', kind: 'jar-lid', at: [62, 34] as Pt }, { id: 'basket', kind: 'basket', at: [51, 34] as Pt }]

const contract: PictureDef = {
  id: 'contract', title: '紙', image: 'contract-stuck', must: [0],
  panels: [{ name: '紙', text: '地上六張，甕裡兩張。「立代管契」，後面黏在一起。', sheet: { image: 'contract-stuck', size: [420, 340], ink: [{ text: '立代管契', rect: [316, 40, 48, 220], size: 40, line: 1.2 }] } }],
}
/** 照著摺痕拆三下，接著就是五頁信。 */
const unfold: PictureDef = {
  ...letter, id: 'letter-fold', must: [0, 1, 2, 3, 4, 5, 6, 7],
  panels: [
    ...[0, 1, 2].map((i) => ({ name: '摺著的信', text: i ? '' : '摺得很緊。', next: '拆開', sheet: { image: 'letter-fold', size: [240, 240] as [number, number], frame: [i, 3] as [number, number] } })),
    ...letter.panels,
  ],
}

const jar: ActDef = {
  id: 'c1-05b', title: '甕', map: 'wuling-town', tone: 'qing', seamless: true,
  hero: { who: 'yu', at: [51, 34], face: 'e' },
  cast: [LUO, CHENG, DOU, { who: 'fang', at: [40, 41], away: true }, { who: 'ding', at: [40, 40], away: true }, { who: 'boPick', at: [41, 42], away: true }],
  noRun: '娘說過，這裡不能跑。',
  things: [...DUG, { id: 'jar', kind: 'jar-full', at: [59, 33] }, { id: 'jar-open', kind: 'jar-empty', at: [59, 33], hidden: true }, { id: 'papers', kind: 'papers', at: [55, 33] }],
  steps: [
    { do: 'pose', who: 'luo', pose: 'busy' }, { do: 'pose', who: 'dou', pose: 'busy' },
    goal(''),
    { do: 'move', who: 'yu', stops: [[51, 34]], wait: true, face: 'e' },
    float('yu', '……甕蓋呢？'),
    HERE('……先看看甕。'), // 補
    goal('看看甕怎麼了'),
    { do: 'points', need: ['lid', 'papers', 'letter'], points: [
      { id: 'grave', at: [52, 32], on: [52, 31, 1], label: '看', quiet: true, steps: [say('c1-05-grave', act('十一座。沒有字。'), yu('早。名字還沒問到。一問，大家就說要收衣服。'))] },
      { id: 'lid', at: [62, 34], label: '看', steps: [say('c1-05-lid', act('倒扣在旁邊，擺得很正。'))] },
      { id: 'soil', at: [66, 34], on: [66, 33, 0.4], label: '看', quiet: true, steps: [say('c1-05-soil', act('一大片。土是冷的。'))] },
      { id: 'papers', at: [55, 34], label: '看', steps: [sound('paper'), { do: 'picture', picture: contract }, float('yu', '代管……代誰管？')] },
      { id: 'letter', at: [59, 34], on: [59, 33, 1.5], label: '看', after: ['lid', 'papers'], steps: [
        { do: 'move', who: 'yu', stops: [[59, 34]], wait: true, face: 'n' },
        say('c1-05-letter', act('甕口最上面，端端正正放著一包東西。'), yu('藥包？……不是。', '認真')),
        { do: 'thing', show: ['jar-open'], hide: ['jar'] }, sound('paper'),
        { do: 'picture', picture: unfold },
        { do: 'gain', keepsake: 'letter' },
      ] },
    ] },
    goal(''),
    say('c1-05-sign', yu('……跟圖上的，一樣。', '認真')),
    sound('steps'),
    { do: 'pose', who: 'luo', pose: 'stand' },
    { do: 'move', who: 'luo', stops: [[38, 41], [56, 41], [57, 38]], speed: 6.5, wait: true, face: 'n' },
    { do: 'pose', who: 'yu', pose: 'stand', face: 's' },
    say('c1-05-d',
      act('（他把信塞進懷裡。）'),
      luo('余第一，手拿出來。'), yu('我剛到。', '認真'), luo('左手。'), yu('左手也是剛到。', '認真'),
      luo('你欠我一百二十文，現在又加一口甕。'), yu('甕是十九年的舊甕，不能算新的價。', '認真'), luo('……你怎麼知道它放了十九年？')),
    { do: 'press', label: '指甕口' },
    { do: 'pose', who: 'yu', pose: 'stand', face: 'n' },
    ...(['fang', 'ding', 'boPick'] as const).map((who, i): Step => ({ do: 'put', who, at: [40 + (i % 2), 40 + i], face: 'e' })),
    { do: 'move', who: 'fang', stops: [[60, 41], [63, 39]], speed: 7, face: 'n' },
    { do: 'move', who: 'ding', stops: [[59, 40], [60, 39]], speed: 6.5, face: 'n' },
    say('c1-05-jar', act('甕口有燒上去的字：景和元年。')),
    { do: 'move', who: 'boPick', stops: [[52, 42], [56, 38], [56, 34]], speed: 5.4, wait: true },
    { do: 'pose', who: 'boPick', pose: 'busy' },
    { do: 'pose', who: 'yu', pose: 'stand', face: 's' },
    say('c1-05-e',
      ding('他天天往墳前跑，我家小三都看見了！'), yu('甕不是我開的。', '認真'), fang('賊都這樣說！我的斗笠就是這樣不見的！'),
      act('（程伯彎腰撿紙，同一張撿了三次才撿起來。）'), bo('沒事。沒事。'),
      luo('天黑以前，給我一個交代！……中午的飯留你一碗，不算錢。')),
    { do: 'thing', hide: ['papers'] },
  ],
}

const pour: ActDef = {
  id: 'c1-05c', title: '把茶倒完', map: 'wuling-town', tone: 'qing', seamless: true,
  hero: { who: 'yu', at: [59, 34], face: 's' },
  cast: [CHENG, DOU, { who: 'luo', at: [57, 38], face: 'n' }, { who: 'fang', at: [63, 39], face: 'n' }, { who: 'ding', at: [60, 39], face: 'n' }, { who: 'boPick', at: [56, 34], face: 's' }],
  noRun: '娘說過，這裡不能跑。',
  things: [...DUG, { id: 'jar-open', kind: 'jar-empty', at: [59, 33] }, ...GRAVES.map((at, i) => ({ id: `cup-${i}`, kind: 'cup', at, hidden: true }))],
  steps: [
    { do: 'pose', who: 'dou', pose: 'busy' },
    { do: 'pose', who: 'boPick', pose: 'stand' },
    { do: 'move', who: 'boPick', stops: [[56, 38], [52, 42], [40, 42]], speed: 3, leave: true },
    // 站到前排的南邊，不擋倒茶的路
    { do: 'move', who: 'luo', stops: [[57, 40]], face: 'n' },
    HERE('茶還沒倒。'),
    goal('把茶倒完'),
    { do: 'points', need: GRAVES.map((_, i) => `cup-${i}`), count: 'cup',
      tally: {
        3: [{ do: 'move', who: 'fang', stops: [[60, 42], [40, 42]], speed: 4, leave: true }],
        5: [{ do: 'move', who: 'ding', stops: [[58, 42], [40, 42]], speed: 4, leave: true }],
        6: [float('yu', '信的事……等一下不知道怎麼說。')],
        8: [float('yu', '土上有露水。跟草上一樣多。')],
        11: [{ do: 'move', who: 'luo', stops: [[55, 42], [40, 42]], speed: 4, leave: true }],
      },
      points: [
        ...GRAVES.map((at, i): Point => ({ id: `cup-${i}`, at: [at[0], at[1] + 1], on: [...at, 0.4], label: '倒茶', steps: [sound('pour'), { do: 'thing', show: [`cup-${i}`] }] })),
        { id: 'luo', who: 'luo', label: '說話', again: true, quiet: true, steps: [float('luo', '看什麼？倒你的茶！涼一杯，我扣你一文！')] },
      ] },
    goal('帶一塊有露水的土'), // 補
    { do: 'points', need: ['dig'], points: [{ id: 'dig', at: [66, 34], on: [66, 33, 0.4], label: '挖一塊', steps: [
      { do: 'pose', who: 'yu', pose: 'crouch', face: 'n' }, sound('rustle'), wait(0.9),
      say('c1-05-soil2', act('（他摘一片芋葉，把帶露水的土包起來。）')),
      { do: 'gain', keepsake: 'soil' }, { do: 'flag', set: { c1_dew_soil: '有' } },
      { do: 'pose', who: 'yu', pose: 'stand', face: 's' },
    ] }] },
    goal(''),
    // 等「拿到了」的字收掉，才不會蓋住他說的話
    wait(2.7),
    float('yu', '先留著。太陽出來就乾了。'),
    wait(3.2),
  ],
}

export const MORNING: ActDef[] = [errand, jar, pour]

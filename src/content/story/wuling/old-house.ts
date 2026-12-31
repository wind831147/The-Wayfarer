import type { ActDef, Fence, Flags, Step } from '../../acts/index.ts'
import type { Pt } from '../../maps/index.ts'
import { flag, float, go, goal, KEEP, said, say, sound, wait, when } from './write.ts'

/**
 * 1-7　門上的洞。午後，竹林與程家老宅。對白照規格 03-day.md 逐字；規格沒寫而補的，後面註明「補」。
 */

const [act, yu, guest, cheng, bo] = [null, 'yu', 'thief', 'cheng', 'bo'].map(said)
const TOWN: Fence = { zone: [[56, 14], [5, 4]], who: 'yu', text: '先看一下是誰。' }
const HOLES = { id: 'twig', kind: 'twig-bare', at: [28, 21] as Pt }
const LOCK = { id: 'lock', kind: 'lock-broken', at: [32, 21] as Pt }
const SCARS = { id: 'scars', kind: 'scars', at: [25, 6] as Pt }

const visitor: ActDef = {
  id: 'c1-07', title: '門上的洞', map: 'wuling-bamboo', tone: 'qing', run: true,
  hero: { who: 'yu', at: [58, 20], face: 's' },
  cast: [{ who: 'thief', at: [29, 9], face: 'n' }],
  things: [HOLES, LOCK, SCARS],
  steps: [
    goal('看看誰進了程家老宅'),
    { do: 'fence', fences: [TOWN] },
    { do: 'points', need: ['table', 'scars'], points: [
      { id: 'lock', at: [32, 22], on: [32, 21, 1.6], label: '看', quiet: true, steps: [say('c1-07-lock', act('被撬斷了。斷口還是亮的。'))] },
      { id: 'holes', at: [28, 22], on: [28, 21.6, 2.2], label: '看', quiet: true, steps: [say('c1-07-holes', act('一排，手指粗細。最左邊那個，插著一根乾掉的竹枝。'), yu('第一筆。'))] },
      { id: 'table', at: [33, 11], on: [33.5, 9.6, 1.3], label: '看', steps: [say('c1-07-table', act('茶具還在桌上，灰積得很厚。靠門那個位子，只剩一圈印子，沒有灰。'), yu('十一只都在。……這個位子少了一只。', '認真'))] },
      { id: 'scars', at: [25, 8], on: [25, 6, 1.5], label: '看', steps: [say('c1-07-scars', act('刀痕有深有淺，有高有低。'), yu('不像一個人砍的。', '認真'))] },
      { id: 'thief', who: 'thief', label: '說話', again: true, quiet: true, steps: [float('thief', '您慢慢看。桌上、牆上，都還沒收。')] },
      { id: 'cliff', at: [12, 11], label: '看', quiet: true, steps: [float('yu', '好遠。')] },
    ], nudge: { seconds: 30, hints: [{ when: {}, steps: [sound('wind'), float('yu', '……門裡有聲音。')] }] } }, // 補：規格是石桌上飛起一點灰
    goal(''),
    go('yu', [[31, 11]], { wait: true, face: 'w' }),
    { do: 'pose', who: 'thief', pose: 'stand', face: 'e' },
    say('c1-07-a',
      guest('小兄弟，借過，借過。這是你家？'), yu('不是。', '認真'), guest('那就好。我最怕碰到主人。'),
      yu('村口的甕，是你挖的？', '認真'), guest('我到的時候已經開了。這張桌子，也有人先來過。'), guest('大概是哪位同行。手腳真乾淨。')),
    go('thief', [[30, 13], [30, 19], [32, 27]], { speed: 5.4, face: 's' }),
    goal('把東西要回來'),
    { do: 'points', need: [], until: [[23, 22], [16, 10]], points: [] },
    goal(''),
    { do: 'camera', view: { shot: 'battle', look: [30, 27], dist: 23, seconds: 1.2 } },
    go('yu', [[29, 25], [27, 27]], { wait: true, face: 'e' }),
    go('thief', [[32, 27]], { speed: 5.4, wait: true, face: 'w' }),
    say('c1-07-b', yu('袋子放下。那是人家家裡的。', '認真'), guest('人家都不在了。'), yu('他還在。他叫程不讓。', '認真')),
    { do: 'duel', foe: 'thief', match: 'digger', won: { c1_robber_result: '贏' }, lost: { c1_robber_result: '輸' } },
    // 斷了就是斷了，換一關也一樣
    { do: 'look', who: 'yu', look: 'yuBare' },
  ],
}

const WON: Flags = { c1_robber_result: '贏' }
const AWAY: Pt[] = [[37, 33], [57, 33]]
const runs: Step[] = [{ do: 'thing', show: ['bundle'] }, sound('bump'), go('thief', AWAY, { speed: 7.5, leave: true })]
const roofTile: Step[] = [sound('spill'), wait(0.7), say('c1-07-tile', act('（一片瓦掉下來，摔在三個人中間。）'))]

const lock: ActDef = {
  id: 'c1-07b', title: '瓦會掉', map: 'wuling-bamboo', tone: 'qing', seamless: true, run: true,
  hero: { who: 'yu', at: [27, 27], face: 'e', look: 'yuBare' },
  cast: [{ who: 'thief', at: [32, 27], face: 'w' }, { who: 'cheng', at: [37, 32], face: 'w', away: true }, { who: 'bo', at: [40, 33], face: 'w', away: true }],
  things: [HOLES, LOCK, SCARS, { id: 'bundle', kind: 'bundle', at: [32, 26], hidden: true }, { id: 'halves', kind: 'pole-down', at: [28, 28] }, { id: 'relocked', kind: 'doors-relocked', at: [30, 21], hidden: true }],
  steps: [
    when(WON, [
      say('c1-07-c1', guest('好說，好說。東西在這裡，人我先帶走。')), ...runs,
      { do: 'put', who: 'cheng', at: [37, 32], face: 'w' }, go('cheng', [[31, 28]], { speed: 6, wait: true, face: 'w' }),
      say('c1-07-c2', act('（程不讓跑過來，喘著。）'), cheng('他是聽到我來才跑的！'), cheng('這場算我半勝。記上！')),
    ], [
      { do: 'put', who: 'cheng', at: [31, 28], face: 'e' }, sound('knock'),
      say('c1-07-c3', act('（鏟子停在半空，被一根竹竿架住。）')), ...runs, wait(1.6), // 等他跑出畫面，才說「他就跑了」
      { do: 'pose', who: 'cheng', pose: 'stand', face: 'w' },
      say('c1-07-c4', cheng('我來了！他就跑了！'), cheng('這場算我一勝。你算半敗。記上！')),
    ]),
    { do: 'camera', view: null },
    say('c1-07-c5', act('（程不讓看著他的手。）'), cheng('第一次看你沒拿竹竿。'), yu('斷了。', '認真')),
    { do: 'press', label: '撿起斷竹竿' },
    { do: 'pose', who: 'yu', pose: 'crouch' }, wait(0.5),
    { do: 'thing', hide: ['halves'] }, { do: 'gain', keepsake: 'half' }, { do: 'pose', who: 'yu', pose: 'stand' }, KEEP,
    { do: 'fence', fences: [{ ...TOWN, text: '東西還沒放回去。' }] }, // 補
    goal('把布袋放回屋裡'), // 補
    go('cheng', [[33, 24]], { face: 'n' }),
    { do: 'points', need: ['bundle', 'return'], points: [
      { id: 'bundle', at: [32, 26], label: '撿起布袋', steps: [sound('rustle'), { do: 'thing', hide: ['bundle'] }] },
      { id: 'return', at: [33, 11], on: [33.5, 9.6, 1.3], label: '放回去', after: ['bundle'], steps: [sound('cup'), wait(0.4), float('yu', '……都在。')] }, // 補
      { id: 'cheng', who: 'cheng', label: '說話', again: true, quiet: true, steps: [float('cheng', '我不進去。……瓦會掉。')] },
      { id: 'holes', at: [28, 22], on: [28, 21.6, 2.2], label: '看', quiet: true, steps: [say('c1-07-holes', act('一排，手指粗細。最左邊那個，插著一根乾掉的竹枝。'), yu('第一筆。'))] },
    ] },
    { do: 'put', who: 'bo', at: [36, 32], face: 'w' }, go('bo', [[29, 24]], { speed: 3, face: 'n' }),
    goal('回到門口'), // 補
    { do: 'points', need: [], until: [[25, 23], [12, 8]], points: [] },
    goal(''),
    go('yu', [[31, 25]], { wait: true, face: 'n' }),
    go('bo', [[29, 23]], { speed: 3, wait: true, face: 'n' }),
    { do: 'camera', view: { look: [30, 26], dist: 22, seconds: 1.2 } },
    say('c1-07-d', act('（程伯從鑰匙串上解下一把舊鎖，換上去，扣好。）')),
    { do: 'thing', show: ['relocked'], hide: ['lock'] }, sound('knock'), wait(0.6),
    { do: 'pose', who: 'bo', pose: 'stand', face: 'e' }, { do: 'pose', who: 'yu', pose: 'stand', face: 'w' },
    { do: 'choose', ask: '問程伯', options: [
      { text: '牆上的刀痕', again: true, once: true, steps: [say('c1-07-d1', bo('官府……先說是流寇，少說五、六個。後來又改口。'), yu('改成什麼？', '認真'), bo('……天黑了。'))] },
      { text: '門上的小洞', again: true, once: true, steps: [say('c1-07-d2', yu('這些洞是做什麼的？', '認真'), bo('封門留的。別敲，瓦會掉。')), ...roofTile] },
      { text: '下山', steps: [] }, // 補
    ] },
    { do: 'camera', view: null },
    float('bo', '……鎖換好了。山裡冷，你們先回去。'),
    go('cheng', [[36, 32], [50, 33]], { speed: 4 }), wait(0.6),
    go('bo', [[36, 32], [48, 33]], { speed: 2.6 }),
    go('yu', [[36, 31], [44, 33]], { wait: true }),
    flag({ c1_house: '有' }),
  ],
}

export const OLD_HOUSE: ActDef[] = [visitor, lock]

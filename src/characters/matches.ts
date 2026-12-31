import type { BoutDef, Intent, MatchDef } from './types.ts'

/** 霧嶺村的比武共用的結果句，出處是規格 06-battles.md 的表。 */
const RESULTS: BoutDef['results'] = {
  strike: { attack: '兩根竹竿撞在一起。', defend: '擋住了。不太痛。', disrupt: '打中了。可是他本來就沒在躲。' },
  charge: { attack: '打中了！他手還拉在後面。', defend: '他還沒出手。手還拉在後面。', disrupt: '氣還沒吸完，被打斷了！' },
  heavy: { attack: '來不及——整個人被撞飛！', defend: '接住了！手麻，人沒倒。', disrupt: '搶在前面！他撲了個空。' },
  brace: { attack: '打在竹竿上，彈回來了。', defend: '兩個人都沒動。', disrupt: '搶先一步，竹竿被挑開！' },
  open: { attack: '結結實實打中了！他根本沒得擋。', defend: '他慢慢站好了。你們對看了一眼。' },
}
const CHENG: Omit<BoutDef, 'limit' | 'shouts'> = {
  openPower: 2.6, judged: true,
  tells: { strike: '腳先動了', charge: '手往後拉，吸了一口氣', heavy: '整個人壓過來', brace: '竹竿豎在面前', open: '撲得太用力，還沒站穩' },
  results: RESULTS, calm: '吸……吐……。（體力回來了。）',
  won: '這一下他沒躲開，一屁股坐到地上！', lost: '沒力氣擋了，一屁股坐到地上。',
}
const HIDE_AND_HIT: Intent[] = ['brace', 'strike', 'brace', 'charge', 'heavy']

/** 長大以後不寫字：看不懂姿勢也打得下去，看懂了剩的體力多很多。 */
const WORDLESS: Partial<BoutDef> = { wordless: true, trades: true, counterPower: 1.2, heavyPower: 1.8 }
const THIEF: Omit<BoutDef, 'shouts'> = {
  ...WORDLESS, openPower: 2.2, judged: true, chatty: true,
  tells: { strike: '鏟子橫著掃過來', charge: '鏟子往後拖，吸了一口氣', heavy: '連人帶鏟壓過來', brace: '縮到鏟子後面', open: '鏟子卡在土裡，拔不出來' },
  results: RESULTS, calm: CHENG.calm, won: '他一屁股坐到地上，還不忘拱手。', lost: CHENG.lost,
}

/**
 * 長大以後的每一場。能力照規格的能力表，打起來的數字照試算調過；大多有回合上限，時間到比誰剩得多。
 * 圖還是場上那個人的，這裡只換數字與說的話。
 */
export const MATCHES: Record<string, MatchDef> = {
  'cheng-10': {
    hero: { stats: { hp: 70, atk: 9, def: 5, spd: 10 }, skills: [] },
    foe: { stats: { hp: 34, atk: 9, def: 5, spd: 9 }, phases: [{ from: 1, pattern: HIDE_AND_HIT }], bout: { ...CHENG, ...WORDLESS, limit: 9, shouts: { braced: '看吧！我說你打不到！' } } },
  },
  'cheng-13': {
    hero: { stats: { hp: 80, atk: 10, def: 6, spd: 10 }, skills: ['disrupt'], qi: 2 },
    foe: { stats: { hp: 49, atk: 9, def: 6, spd: 9 }, phases: [{ from: 1, pattern: HIDE_AND_HIT }], bout: { ...CHENG, ...WORDLESS, limit: 9, shouts: { broken: '你偷跑！' } } },
  },
  // 打兩回合手就沒力了，輸贏不算
  'cheng-16': {
    hero: { stats: { hp: 90, atk: 10, def: 7, spd: 10 }, skills: ['disrupt'] },
    foe: { stats: { hp: 48, atk: 10, def: 6, spd: 9 }, phases: [{ from: 1, pattern: ['strike', 'charge'] }], bout: { ...CHENG, ...WORDLESS, limit: 2, shouts: {} } },
  },
  'cheng-16b': {
    hero: { stats: { hp: 90, atk: 10, def: 7, spd: 10 }, skills: ['surge', 'disrupt', 'renew'], hp: 0.4, qi: 3 },
    foe: { stats: { hp: 48, atk: 11, def: 7, spd: 9 }, phases: [{ from: 1, pattern: ['strike', 'brace', 'charge', 'heavy', 'strike'] }], bout: { ...CHENG, ...WORDLESS, limit: 16, shouts: {} } },
  },
  // 蓄力是整個人張開，架盾是縮起來：要看清楚再選
  'digger': {
    hero: { stats: { hp: 100, atk: 10, def: 8, spd: 10 }, skills: ['surge', 'disrupt', 'renew'] },
    foe: { stats: { hp: 80, atk: 13, def: 6, spd: 9 }, phases: [{ from: 1, pattern: ['strike', 'charge', 'heavy', 'brace', 'charge', 'heavy', 'brace'] }], bout: { ...THIEF, limit: 20, snapAt: 0.5, shouts: { shield: '您請，您請。', charge: '得罪，得罪。', hurt: '好身手，好身手。' } } },
  },
  // 全章的總複習。太長他就自己放下竹竿
  'cheng-19': {
    hero: { stats: { hp: 100, atk: 10, def: 8, spd: 10 }, skills: ['surge', 'disrupt', 'renew'] },
    foe: {
      stats: { hp: 80, atk: 13, def: 6, spd: 9 },
      phases: [{ from: 1, pattern: ['strike', 'charge', 'heavy', 'strike', 'brace'] }, { from: 0.5, pattern: ['charge', 'heavy', 'brace', 'charge', 'heavy', 'strike'] }],
      bout: { ...CHENG, ...WORDLESS, limit: 15, shouts: { open: '先說好，輸的不准走！', phase: '……算了，輸的也可以走。', blocked: '從八歲開始，你就會這招。', limit: '天要亮了。算我贏一點點。' } },
    },
  },
}

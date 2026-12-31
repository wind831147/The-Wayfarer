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

/**
 * 長大以後的每一場。體力、出招照規格的能力表，全部有回合上限，時間到比誰剩得多。
 * 圖還是場上那個人的，這裡只換數字與說的話。
 */
export const MATCHES: Record<string, MatchDef> = {
  'cheng-10': {
    hero: { stats: { hp: 70, atk: 9, def: 5, spd: 10 }, skills: [] },
    foe: { stats: { hp: 30, atk: 9, def: 5, spd: 9 }, phases: [{ from: 1, pattern: HIDE_AND_HIT }], bout: { ...CHENG, limit: 5, shouts: { braced: '看吧！我說你打不到！' } } },
  },
  'cheng-13': {
    hero: { stats: { hp: 80, atk: 10, def: 6, spd: 10 }, skills: ['disrupt'], qi: 2 },
    foe: { stats: { hp: 36, atk: 10, def: 6, spd: 9 }, phases: [{ from: 1, pattern: HIDE_AND_HIT }], bout: { ...CHENG, limit: 5, shouts: { broken: '你偷跑！' } } },
  },
  // 打兩回合手就沒力了，輸贏不算
  'cheng-16': {
    hero: { stats: { hp: 90, atk: 10, def: 7, spd: 10 }, skills: ['disrupt'] },
    foe: { stats: { hp: 36, atk: 10, def: 6, spd: 9 }, phases: [{ from: 1, pattern: ['strike', 'charge'] }], bout: { ...CHENG, limit: 2, shouts: {} } },
  },
  // 照仙劍一的打法試做：不寫字，看不懂姿勢也打得贏，看懂了剩的體力多很多
  'cheng-16b': {
    hero: { stats: { hp: 90, atk: 10, def: 7, spd: 10 }, skills: ['surge', 'disrupt', 'renew'], hp: 0.4, qi: 3 },
    foe: { stats: { hp: 48, atk: 11, def: 7, spd: 9 }, phases: [{ from: 1, pattern: ['strike', 'brace', 'charge', 'heavy', 'strike'] }], bout: { ...CHENG, limit: 16, heavyPower: 1.8, counterPower: 1.2, trades: true, shouts: {} } },
  },
}

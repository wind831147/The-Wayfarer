import type { BoutDef, CharacterDef } from './types.ts'

/** 1-3 九歲的程不讓。數字、描述、喊話照 06-battles.md。 */
const FIRST_BOUT: BoutDef = {
  heavyPower: 2.95, openPower: 2.6, mercyFrom: 3, limit: 20,
  tells: { strike: '腳先動了', charge: '手往後拉，吸了一口氣', heavy: '整個人壓過來', open: '撲得太用力，還沒站穩' },
  results: {
    strike: { attack: '兩根竹竿撞在一起。', defend: '擋住了。不太痛。' },
    charge: { attack: '打中了！他手還拉在後面。', defend: '他還沒出手。手還拉在後面。' },
    heavy: { attack: '來不及——整個人被撞飛！', defend: '接住了！手麻，人沒倒。' },
    open: { attack: '結結實實打中了！他根本沒得擋。', defend: '他慢慢站好了。你們對看了一眼。' },
  },
  won: '這一下他沒躲開，一屁股坐到地上！', lost: '沒力氣擋了，一屁股坐到地上。',
  shouts: {
    open: '看好了！', charge: '這招我練了一早上！', heavy: '你怎麼不擋！', early: '喂，我還沒出手耶。',
    earlyAgain: '我舉這麼高，你等我下來再擋啊！', blocked: '……你怎麼知道？', limit: '你一直擋！那算我贏！',
  },
}

export const CHARACTERS: Record<string, CharacterDef> = {
  // ── 霧嶺村 ──
  yu8: {
    id: 'yu8', name: '阿歸', role: 'player',
    silhouette: '八歲的余歸：一頭亂髮綁著長長的朱紅髮帶，背一根比人高的翠綠竹竿',
    appearance: { kind: 'block', color: '#3f5f86', size: [0.62, 1.5] },
    move: { walk: 4.2, run: 7 }, stats: { hp: 60, atk: 8, def: 4, spd: 10 }, equipment: {},
  },
  mom: npc('mom', '母親', '深紫梅色長衣、淺灰圍裙，左手燈籠右手竹籃', '#5a3f58', [0.72, 2.3]),
  ch9: {
    id: 'ch9', name: '程不讓', role: 'enemy',
    silhouette: '九歲的程不讓：歪掉的玉冠、藍黑馬尾、墨綠背心，腰上一本大冊子',
    appearance: { kind: 'block', color: '#2f5a4a', size: [0.62, 1.6] },
    move: { walk: 4.2, run: 6.3 }, stats: { hp: 55, atk: 6, def: 4, spd: 9 }, equipment: {},
    phases: [
      { from: 1, pattern: ['strike'] },
      { from: 0.75, round: 2, pattern: ['charge', 'heavy', 'strike', 'strike'], line: '他退了半步。' },
    ],
    bout: FIRST_BOUT,
  },
  // 長大以後。比武的能力與出招每一場不同，寫在 matches.ts
  yu13rag: grown('yu13rag', '阿歸', '十三歲的余歸：抽高了，褲子用舊布條綁著，背後一根竹竿', '#3f5f86', [0.66, 1.9]),
  yu13: grown('yu13', '阿歸', '十三歲的余歸，腰上多了一條朱紅腰帶', '#3f5f86', [0.66, 1.9]),
  yu: grown('yu', '阿歸', '余歸：朱紅髮帶與腰帶，靛青短衣，背後一根翠綠竹竿', '#3f5f86', [0.7, 2.2]),
  ch13: grown('ch13', '程不讓', '十三歲的程不讓：玉冠還是歪的，墨綠背心短了一截', '#2f5a4a', [0.66, 2]),
  cheng16: grown('cheng16', '程不讓', '十六歲的程不讓：高馬尾、墨綠長衫，左腳光著', '#2f5a4a', [0.7, 2.3]),
  cheng: grown('cheng', '程不讓', '十九歲的程不讓：高馬尾、玉冠、墨綠長衫', '#2f5a4a', [0.7, 2.4]),
  ma: npc('ma', '麻叔', '瘦、駝背，手上兩顆骰子', '#6b5a48', [0.7, 2.1]),
  dou: npc('dou', '豆子', '沖天小辮，背後一根帶葉的樹枝', '#7a6a3f', [0.55, 1.4]),
  ding: npc('ding', '丁二嫂', '背上一個嬰兒，手指著別的孩子', '#7d5560', [0.75, 2.1]),
  fang: npc('fang', '方大', '沒戴斗笠，額頭曬得很紅', '#6f6a4a', [0.75, 2.2]),
  he: npc('he', '何師傅', '門口編竹簍', '#4f6350', [0.75, 2.1]),
  cai: npc('cai', '蔡順', '貨郎擔子，走到哪搖到哪', '#5a5f78', [0.75, 2.1]),
  xu: npc('xu', '許阿公', '坐在小凳上剝花生', '#7b6f6a', [0.7, 1.6]),
  bo: npc('bo', '程伯', '白鬍子，拄著拐杖掃地', '#565c60', [0.7, 2]),
  boPick: npc('boPick', '程伯', '彎著腰撿紙', '#565c60', [0.7, 2]),
  pig: { ...npc('pig', '豬', '跑得比較快的那隻', '#c79a8c', [1, 1.1]), move: { walk: 6, run: 8 } },
  wen: npc('wen', '溫老爹', '窗後的聲音', '#565c60', [0.7, 2]),
  thief: grown('thief', '扛鏟子的客人', '比人高的長鏟、圓布袋，說話時先拱手', '#7a6248', [0.75, 2.2]),
  luo: npc('luo', '羅嬸', '圓身、寬袖，手上一把算盤', '#7a5a3a', [0.8, 2]),

  // ── 四季原型 ──
  hero: {
    id: 'hero',
    name: '旅人',
    role: 'player',
    silhouette: '暫定色塊；之後以高對比圍巾作為遠景辨識點',
    appearance: { kind: 'block', color: '#ff4d3d', size: [0.6, 0.95] },
    move: { walk: 4.2, run: 7 },
    stats: { hp: 100, atk: 10, def: 8, spd: 10 },
    equipment: { weapon: 'traveler-staff' },
    skills: [{ id: 'disrupt', level: 1 }, { id: 'renew', level: 2 }],
  },
  // 以下 NPC 為暫定，劇情定案後再調整
  elder: npc('elder', '村長', '駝背、長鬍子、拄拐杖', '#6a5acd', [0.62, 0.8]),
  'flower-child': npc('flower-child', '花童', '大草帽、抱著比臉還大的花束', '#ffd23f', [0.46, 0.6]),
  thornling: {
    id: 'thornling',
    name: '刺蔓',
    role: 'enemy',
    silhouette: '捲成一團的荊棘，蓄力時尖刺全部張開',
    appearance: { kind: 'block', color: '#8e1f5c', size: [0.85, 0.8] },
    move: { walk: 2, run: 3 },
    stats: { hp: 75, atk: 16, def: 6, spd: 6 },
    equipment: {},
    ai: { charge: 0.45, brace: 0 },
    exp: 12,
    drops: [{ id: 'spring-nectar', chance: 0.7 }, { id: 'spring-thorn-whip', chance: 0.4 }, { id: 'spring-silk-knot', chance: 0.4 }, { id: 'spring-petal-robe', chance: 0.4 }],
  },
  // 暫定的第一章頭目，身分等劇情定案後再決定
  'bloom-armor': {
    id: 'bloom-armor',
    name: '櫻鎧',
    role: 'enemy',
    silhouette: '櫻樹根纏住的高大空鎧甲，變招後肩頭整片開花',
    appearance: { kind: 'block', color: '#6b3f63', size: [1.2, 1.7] },
    move: { walk: 1.5, run: 2 },
    stats: { hp: 180, atk: 18, def: 8, spd: 8 },
    equipment: {},
    phases: [
      { from: 1, pattern: ['strike', 'charge', 'heavy', 'strike', 'brace'] },
      { from: 0.5, pattern: ['charge', 'heavy', 'heavy', 'brace', 'strike'], line: '滿身的花苞一口氣綻開了！', color: '#f08bb4' },
    ],
    exp: 40,
    drops: [{ id: 'spring-bloom-heart', chance: 1 }],
  },
  mossback: {
    id: 'mossback',
    name: '苔石',
    role: 'enemy',
    silhouette: '矮胖石塊頂著一叢苔，架盾時縮成扁平一片',
    appearance: { kind: 'block', color: '#5a6472', size: [1, 0.75] },
    move: { walk: 1, run: 1.5 },
    stats: { hp: 60, atk: 17, def: 10, spd: 3 },
    equipment: {},
    ai: { charge: 0.25, brace: 0.4 },
    exp: 16,
    drops: [{ id: 'spring-tea', chance: 0.7 }, { id: 'spring-moss-mail', chance: 0.4 }, { id: 'spring-straw-hat', chance: 0.4 }],
  },
  peddler: npc('peddler', '行商', '比人還高的背架', '#2fa39a', [0.66, 1.05]),
}

/** 會自己走來走去、也會比武的人。 */
function grown(id: string, name: string, silhouette: string, color: string, size: [number, number]): CharacterDef {
  return { ...npc(id, name, silhouette, color, size), role: id.startsWith('yu') ? 'player' : 'companion', move: { walk: 4.2, run: 7 }, stats: { hp: 100, atk: 10, def: 8, spd: 10 } }
}

function npc(id: string, name: string, silhouette: string, color: string, size: [number, number]): CharacterDef {
  return {
    id, name, silhouette, role: 'npc',
    appearance: { kind: 'block', color, size },
    move: { walk: 2.5, run: 4 },
    stats: { hp: 1, atk: 0, def: 0, spd: 1 },
    equipment: {},
  }
}

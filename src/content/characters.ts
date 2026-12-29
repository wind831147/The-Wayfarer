import type { CharacterDef } from './types.ts'

export const CHARACTERS: Record<string, CharacterDef> = {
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

function npc(id: string, name: string, silhouette: string, color: string, size: [number, number]): CharacterDef {
  return {
    id, name, silhouette, role: 'npc',
    appearance: { kind: 'block', color, size },
    move: { walk: 2.5, run: 4 },
    stats: { hp: 1, atk: 0, def: 0, spd: 1 },
    equipment: {},
  }
}

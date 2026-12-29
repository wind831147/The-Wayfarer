import type { EquipmentDef } from './types.ts'

const LIST: EquipmentDef[] = [
  { id: 'traveler-staff', name: '旅人木杖', slot: 'weapon', rarity: 'common', chapter: 1, modifiers: { atk: 3 }, tint: '#a9794a', description: '走過很多路的人留下的手杖，握把已被磨得發亮。' },
  { id: 'spring-thorn-whip', name: '荊棘鞭', slot: 'weapon', rarity: 'rare', chapter: 1, modifiers: { atk: 6, def: -1 }, tint: '#b8326f', description: '刺蔓褪下的藤條，揮得太急會扎到自己。' },
  { id: 'spring-moss-mail', name: '苔甲', slot: 'body', rarity: 'rare', chapter: 1, modifiers: { def: 6, spd: -1 }, tint: '#6f8f5a', description: '苔石剝落的外殼，雨天會長出新的苔。' },
  { id: 'spring-petal-robe', name: '花瓣羽織', slot: 'body', rarity: 'common', chapter: 1, modifiers: { hp: 10, def: 1 }, tint: '#ef9dbb', description: '村裡的人用落櫻染的，洗幾次都還有香氣。' },
  { id: 'spring-straw-hat', name: '草笠', slot: 'head', rarity: 'common', chapter: 1, modifiers: { def: 2, spd: 1 }, tint: '#d9b562', description: '帽緣補過三次，每次用的線顏色都不同。' },
  { id: 'spring-silk-knot', name: '絲線結', slot: 'accessory', rarity: 'common', chapter: 1, modifiers: { hp: 15 }, tint: '#e2574c', description: '出門前繫上，據說能把人平安帶回來。' },
  { id: 'spring-bloom-heart', name: '櫻鎧之心', slot: 'accessory', rarity: 'epic', chapter: 1, modifiers: { hp: 20, atk: 3 }, tint: '#f08bb4', description: '鎧甲胸口裡唯一的東西，一朵不會謝的花。' },
]

export const EQUIPMENT: Record<string, EquipmentDef> = Object.fromEntries(LIST.map((e) => [e.id, e]))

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
  },
}

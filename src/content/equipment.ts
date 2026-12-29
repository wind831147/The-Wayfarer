import type { EquipmentDef } from './types.ts'

export const EQUIPMENT: Record<string, EquipmentDef> = {
  'traveler-staff': {
    id: 'traveler-staff',
    name: '旅人木杖',
    slot: 'weapon',
    rarity: 'common',
    modifiers: { atk: 3 },
    description: '走過很多路的人留下的手杖，握把已被磨得發亮。',
  },
}

/** 能力值。裝備與角色共用，所以放在比較底層的這裡。 */
export interface Stats { hp: number; atk: number; def: number; spd: number }

export type EquipSlot = 'weapon' | 'body' | 'head' | 'accessory'

export interface EquipmentDef {
  id: string
  name: string
  slot: EquipSlot
  rarity: 'common' | 'rare' | 'epic' | 'legendary'
  modifiers: Partial<Stats>
  description: string
  /** 取得的章節，決定數值預算。 */
  chapter: 1 | 2 | 3 | 4
  /** 圖示主色。 */
  tint: string
}

/** 掉落物：裝備或道具 id，各自獨立判定。 */
export interface Drop { id: string; chance: number }

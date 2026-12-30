import { type Bag, type EquipSlot, Inventory, ITEMS, type Stats } from '../items/index.ts'
import { effectiveStats } from './stats.ts'
import type { CharacterDef } from './types.ts'

/** 每升一級增加的能力。 */
const GROWTH: Stats = { hp: 12, atk: 2, def: 1, spd: 1 }

export function expToNext(level: number): number {
  return 20 + (level - 1) * 15
}

/** 成長要存進存檔的部分。 */
export interface ProgressData {
  level: number
  exp: number
  hp: number
  gear: string[]
  equipped: Partial<Record<EquipSlot, string>>
  bag: Bag
}

/** 主角跨戰鬥保留的狀態；完整存檔格式見 save 模組。 */
export class Progress {
  readonly def: CharacterDef
  readonly inventory: Inventory
  level = 1
  exp = 0
  hp: number

  constructor(def: CharacterDef) {
    this.def = def
    this.inventory = new Inventory(def.equipment)
    this.hp = this.stats.hp
  }

  get stats(): Stats {
    const s = effectiveStats({ ...this.def, equipment: this.inventory.equipped })
    for (const key of Object.keys(GROWTH) as (keyof Stats)[]) s[key] += GROWTH[key] * (this.level - 1)
    return s
  }

  get skills(): string[] {
    return (this.def.skills ?? []).filter((s) => s.level <= this.level).map((s) => s.id)
  }

  /** 套用存檔；不給資料則回到初始狀態。 */
  restore(data?: ProgressData): void {
    const { inventory } = this
    this.level = data?.level ?? 1
    this.exp = data?.exp ?? 0
    inventory.equipped = { ...(data?.equipped ?? this.def.equipment) }
    inventory.gear = data ? [...data.gear] : Object.values(this.def.equipment)
    inventory.bag = { ...data?.bag }
    this.hp = Math.min(data?.hp ?? Infinity, this.stats.hp)
  }

  /** 穿脫裝備；體力上限降低時，目前體力跟著壓低。 */
  toggleGear(id: string): void {
    this.inventory.toggle(id)
    this.hp = Math.min(this.hp, this.stats.hp)
  }

  /** 戰鬥外能否使用道具。 */
  canUse(id: string): boolean {
    return !!this.inventory.bag[id] && ITEMS[id].effect.kind === 'heal' && this.hp < this.stats.hp
  }

  useItem(id: string): boolean {
    if (!this.canUse(id) || !this.inventory.take(id)) return false
    this.hp = Math.min(this.stats.hp, this.hp + ITEMS[id].effect.amount)
    return true
  }

  /** 完全恢復；本來就滿的話回傳 false。 */
  rest(): boolean {
    if (this.hp >= this.stats.hp) return false
    this.hp = this.stats.hp
    return true
  }

  /** 獲得經驗；升級時體力全滿。回傳升了幾級與新學會的技能。 */
  gain(exp: number): { levels: number; learned: string[] } {
    const before = this.skills
    const from = this.level
    this.exp += exp
    while (this.exp >= expToNext(this.level)) {
      this.exp -= expToNext(this.level)
      this.level++
    }
    if (this.level > from) this.hp = this.stats.hp
    return { levels: this.level - from, learned: this.skills.filter((s) => !before.includes(s)) }
  }
}

import { EQUIPMENT } from '../content/equipment.ts'
import { ITEMS } from '../content/items.ts'
import type { CharacterDef, EquipSlot, Stats } from '../content/types.ts'

export const SLOTS: EquipSlot[] = ['weapon', 'body', 'head', 'accessory']
export type Bag = Record<string, number>

/** 擁有的裝備、身上穿的裝備與消耗道具；三者都可直接存檔。 */
export class Inventory {
  readonly gear: string[]
  readonly equipped: Partial<Record<EquipSlot, string>>
  bag: Bag = {}

  constructor(equipment: Partial<Record<EquipSlot, string>> = {}) {
    this.equipped = { ...equipment }
    this.gear = Object.values(equipment)
  }

  /** 收下物品。同一件裝備不重複持有，已經有了回傳 false。 */
  add(id: string): boolean {
    if (ITEMS[id]) {
      this.bag[id] = (this.bag[id] ?? 0) + 1
      return true
    }
    if (!EQUIPMENT[id] || this.gear.includes(id)) return false
    this.gear.push(id)
    return true
  }

  /** 穿上；已經穿著則脫下。 */
  toggle(id: string): void {
    if (!this.gear.includes(id)) return
    const { slot } = EQUIPMENT[id]
    if (this.equipped[slot] === id) delete this.equipped[slot]
    else this.equipped[slot] = id
  }

  take(id: string): boolean {
    return takeFrom(this.bag, id)
  }

  /** 若切換這件裝備，各項能力的變化。 */
  compare(id: string): Partial<Stats> {
    const def = EQUIPMENT[id]
    const worn = this.equipped[def.slot]
    const next = worn === id ? {} : def.modifiers
    const now = worn ? EQUIPMENT[worn].modifiers : {}
    const diff: Partial<Stats> = {}
    for (const key of ['hp', 'atk', 'def', 'spd'] as const) {
      const d = (next[key] ?? 0) - (now[key] ?? 0)
      if (d) diff[key] = d
    }
    return diff
  }
}

export function takeFrom(bag: Bag, id: string): boolean {
  if (!bag[id]) return false
  bag[id]--
  if (!bag[id]) delete bag[id]
  return true
}

/** 擲出掉落物；已持有的裝備不會再掉。 */
export function rollDrops(enemy: CharacterDef, inventory: Inventory, rng: () => number = Math.random): string[] {
  return (enemy.drops ?? []).filter((d) => rng() < d.chance && !inventory.gear.includes(d.id)).map((d) => d.id)
}

export function lootName(id: string): string {
  return ITEMS[id]?.name ?? EQUIPMENT[id].name
}

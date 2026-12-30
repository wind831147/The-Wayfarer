import { EQUIPMENT, type Stats } from '../items/index.ts'
import type { CharacterDef } from './types.ts'

/** 基礎能力加上身上裝備。 */
export function effectiveStats(def: CharacterDef): Stats {
  const total = { ...def.stats }
  for (const id of Object.values(def.equipment)) {
    const mods = EQUIPMENT[id].modifiers
    for (const key of Object.keys(mods) as (keyof Stats)[]) total[key] += mods[key] ?? 0
  }
  return total
}

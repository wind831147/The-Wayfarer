import type { CharacterDef, Stats } from '../content/types.ts'
import { effectiveStats } from './battle.ts'

/** 每升一級增加的能力。 */
const GROWTH: Stats = { hp: 12, atk: 2, def: 1, spd: 1 }

export function expToNext(level: number): number {
  return 20 + (level - 1) * 15
}

/** 主角跨戰鬥保留的狀態；日後存檔存 level、exp、hp。 */
export class Progress {
  readonly def: CharacterDef
  level = 1
  exp = 0
  hp: number

  constructor(def: CharacterDef) {
    this.def = def
    this.hp = this.stats.hp
  }

  get stats(): Stats {
    const s = effectiveStats(this.def)
    for (const key of Object.keys(GROWTH) as (keyof Stats)[]) s[key] += GROWTH[key] * (this.level - 1)
    return s
  }

  get skills(): string[] {
    return (this.def.skills ?? []).filter((s) => s.level <= this.level).map((s) => s.id)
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

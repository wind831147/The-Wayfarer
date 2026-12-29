import { EQUIPMENT } from '../content/equipment.ts'
import type { CharacterDef, Stats } from '../content/types.ts'

export type Command = 'attack' | 'defend'
/** 敵人這回合會做的事，行動前就會讓玩家看到。 */
export type Intent = 'strike' | 'charge' | 'heavy'
export type Side = 'hero' | 'enemy'

export type BattleEvent =
  | { kind: 'hit'; by: Side; damage: number; hp: number; strong: boolean; guarded: boolean }
  | { kind: 'guard' }
  | { kind: 'charge' }
  /** 防住重擊，下一次攻擊加倍。 */
  | { kind: 'insight' }
  | { kind: 'end'; result: 'win' | 'lose' }

/** 平衡用的數值都集中在這裡。 */
export const BALANCE = {
  heavyPower: 3.1,
  insightPower: 2,
  guardTaken: 0.25,
  /** 一般回合選擇蓄力的機率。 */
  chargeChance: 0.45,
  variance: 0.1,
}

export interface Fighter { def: CharacterDef; stats: Stats; hp: number }

/** 基礎能力加上身上裝備。 */
export function effectiveStats(def: CharacterDef): Stats {
  const total = { ...def.stats }
  for (const id of Object.values(def.equipment)) {
    const mods = EQUIPMENT[id].modifiers
    for (const key of Object.keys(mods) as (keyof Stats)[]) total[key] += mods[key] ?? 0
  }
  return total
}

/** 回合制戰鬥規則（不含畫面）。每次 act 走完一回合，回傳依序發生的事。 */
export class Battle {
  readonly hero: Fighter
  readonly enemy: Fighter
  intent: Intent
  /** 看破：下一次攻擊加倍。 */
  insight = false
  result: 'win' | 'lose' | null = null
  private readonly rng: () => number

  constructor(hero: CharacterDef, enemy: CharacterDef, rng: () => number = Math.random) {
    this.rng = rng
    const fighter = (def: CharacterDef): Fighter => {
      const stats = effectiveStats(def)
      return { def, stats, hp: stats.hp }
    }
    this.hero = fighter(hero)
    this.enemy = fighter(enemy)
    this.intent = 'strike' // 第一回合固定普攻，讓玩家先看懂
  }

  act(command: Command): BattleEvent[] {
    if (this.result) return []
    const events: BattleEvent[] = []
    const guarding = command === 'defend'
    // 防禦一定先生效；攻擊則依速度決定先後
    if (guarding) events.push({ kind: 'guard' })
    const heroFirst = this.hero.stats.spd >= this.enemy.stats.spd
    if (!guarding && heroFirst) this.heroAttack(events)
    if (!this.result) this.enemyAct(guarding, events)
    if (!guarding && !heroFirst && !this.result) this.heroAttack(events)
    if (this.result) events.push({ kind: 'end', result: this.result })
    return events
  }

  private heroAttack(events: BattleEvent[]): void {
    const strong = this.insight
    this.insight = false
    this.hit('hero', strong ? BALANCE.insightPower : 1, strong, false, events)
  }

  private enemyAct(guarding: boolean, events: BattleEvent[]): void {
    const intent = this.intent
    if (intent === 'charge') {
      events.push({ kind: 'charge' })
      this.intent = 'heavy'
      return
    }
    const heavy = intent === 'heavy'
    this.hit('enemy', heavy ? BALANCE.heavyPower : 1, heavy, guarding, events)
    if (heavy && guarding && !this.result) {
      this.insight = true
      events.push({ kind: 'insight' })
    }
    this.intent = !heavy && this.rng() < BALANCE.chargeChance ? 'charge' : 'strike'
  }

  private hit(by: Side, power: number, strong: boolean, guarded: boolean, events: BattleEvent[]): void {
    const from = by === 'hero' ? this.hero : this.enemy
    const to = by === 'hero' ? this.enemy : this.hero
    const spread = 1 + (this.rng() * 2 - 1) * BALANCE.variance
    const raw = from.stats.atk * power * spread - to.stats.def / 2
    const damage = Math.max(1, Math.round(raw * (guarded ? BALANCE.guardTaken : 1)))
    to.hp = Math.max(0, to.hp - damage)
    events.push({ kind: 'hit', by, damage, hp: to.hp, strong, guarded })
    if (to.hp === 0) this.result = by === 'hero' ? 'win' : 'lose'
  }
}

/** 自動行走時的打法，也是平衡測試中「看懂預告的玩家」。 */
export function readTheEnemy(battle: Battle): Command {
  return battle.intent === 'heavy' ? 'defend' : 'attack'
}

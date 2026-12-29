import { EQUIPMENT } from '../content/equipment.ts'
import { ITEMS, type ItemDef } from '../content/items.ts'
import { SKILLS, type SkillDef } from '../content/skills.ts'
import type { CharacterDef, Stats } from '../content/types.ts'
import { takeFrom, type Bag } from './inventory.ts'

/** attack、defend、flee、技能 id，或 item:<道具 id>。 */
export type Command = string
/** 敵人這回合會做的事，行動前就會讓玩家看到。 */
export type Intent = 'strike' | 'charge' | 'heavy' | 'brace'
export type Side = 'hero' | 'enemy'
export type Result = 'win' | 'lose' | 'fled'

export type BattleEvent =
  | { kind: 'hit'; by: Side; damage: number; hp: number; strong: boolean; guarded: boolean; counter?: boolean }
  | { kind: 'guard' }
  | { kind: 'charge' }
  | { kind: 'brace' }
  /** 防住重擊，下一次攻擊加倍。 */
  | { kind: 'insight' }
  | { kind: 'skill'; name: string }
  | { kind: 'item'; name: string }
  | { kind: 'qi'; amount: number }
  | { kind: 'heal'; amount: number; hp: number }
  /** 敵人的行動被打斷。 */
  | { kind: 'broken' }
  | { kind: 'end'; result: Result }

/** 平衡用的數值都集中在這裡。 */
export const BALANCE = {
  heavyPower: 3.1,
  insightPower: 2,
  guardTaken: 0.25,
  /** 攻擊架盾的敵人：傷害比例與反擊威力。反擊不能太輕，否則裝備好了就能無視架盾。 */
  braceTaken: 0.25,
  counterPower: 1.8,
  variance: 0.1,
  qiMax: 5,
  qiStart: 1,
  qiAttack: 1,
  qiGuard: 1,
  qiInsight: 2,
}

export interface Fighter { def: CharacterDef; stats: Stats; hp: number }

/** 開戰時主角的狀態；不給則以滿血的初始能力開戰。 */
export interface HeroState { stats: Stats; hp: number; skills: string[]; bag?: Bag }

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
  readonly skills: SkillDef[]
  /** 攜帶的道具；使用時直接扣除傳入的背包。 */
  readonly bag: Bag
  intent: Intent = 'strike' // 第一回合固定普攻，讓玩家先看懂
  /** 看破：下一次攻擊加倍。 */
  insight = false
  qi = BALANCE.qiStart
  result: Result | null = null
  private readonly rng: () => number

  constructor(hero: CharacterDef, enemy: CharacterDef, rng: () => number = Math.random, state?: HeroState) {
    this.rng = rng
    const stats = state?.stats ?? effectiveStats(hero)
    this.hero = { def: hero, stats, hp: state?.hp ?? stats.hp }
    const enemyStats = effectiveStats(enemy)
    this.enemy = { def: enemy, stats: enemyStats, hp: enemyStats.hp }
    this.bag = state?.bag ?? {}
    this.skills = (state?.skills ?? (hero.skills ?? []).filter((s) => s.level === 1).map((s) => s.id)).map((id) => SKILLS[id])
  }

  get commands(): Command[] {
    return ['attack', 'defend', ...this.skills.map((s) => s.id), ...Object.keys(this.bag).map((id) => `item:${id}`), 'flee']
  }

  can(command: Command): boolean {
    if (this.result || !this.commands.includes(command)) return false
    const item = itemOf(command)
    // 用了也沒效果的道具不讓玩家浪費
    if (item) return item.effect.kind === 'heal' ? this.hero.hp < this.hero.stats.hp : this.qi < BALANCE.qiMax
    const skill = this.skills.find((s) => s.id === command)
    return !skill || this.qi >= skill.cost
  }

  /** 指令無法使用時回傳空陣列，且不消耗回合。 */
  act(command: Command): BattleEvent[] {
    if (!this.can(command)) return []
    const events: BattleEvent[] = []
    if (command === 'flee') {
      this.result = 'fled'
      return [{ kind: 'end', result: 'fled' }]
    }
    const skill = this.skills.find((s) => s.id === command)
    const guarding = command === 'defend'
    // 防禦與技能一定先生效；普通攻擊依速度決定先後
    if (guarding) {
      events.push({ kind: 'guard' })
      this.addQi(BALANCE.qiGuard)
    }
    if (skill) this.useSkill(skill, events)
    const item = itemOf(command)
    if (item) this.useItem(item, events)
    if (command === 'attack') {
      // 架盾在整個回合都有效，與速度無關
      if (this.intent === 'brace') this.enemyAct(false, events)
      const heroFirst = this.intent === 'brace' || this.hero.stats.spd >= this.enemy.stats.spd
      const intent = this.intent
      if (heroFirst) this.heroAttack(events)
      if (!this.result && intent !== 'brace') this.enemyAct(false, events)
      if (!heroFirst && !this.result) this.heroAttack(events)
      if (intent === 'brace') this.chooseNext('brace')
    } else if (!this.result) {
      const intent = this.intent
      this.enemyAct(guarding, events)
      if (intent === 'brace') this.chooseNext('brace')
    }
    if (this.result) events.push({ kind: 'end', result: this.result })
    return events
  }

  private addQi(n: number): void {
    this.qi = Math.min(BALANCE.qiMax, this.qi + n)
  }

  private useSkill(skill: SkillDef, events: BattleEvent[]): void {
    this.qi -= skill.cost
    events.push({ kind: 'skill', name: skill.name })
    const { effect } = skill
    if (effect.kind === 'heal') {
      this.heal(Math.round(this.hero.stats.hp * effect.ratio), events)
      return
    }
    const interrupted = this.intent !== 'strike'
    this.hit('hero', effect.power * this.spendInsight(), true, false, events)
    if (this.result || !interrupted) return
    events.push({ kind: 'broken' })
    this.intent = 'strike'
    this.stunned = true
  }

  private useItem(item: ItemDef, events: BattleEvent[]): void {
    takeFrom(this.bag, item.id)
    events.push({ kind: 'item', name: item.name })
    if (item.effect.kind === 'heal') this.heal(item.effect.amount, events)
    else {
      const before = this.qi
      this.addQi(item.effect.amount)
      events.push({ kind: 'qi', amount: this.qi - before })
    }
  }

  private heal(amount: number, events: BattleEvent[]): void {
    const healed = Math.min(this.hero.stats.hp - this.hero.hp, amount)
    this.hero.hp += healed
    events.push({ kind: 'heal', amount: healed, hp: this.hero.hp })
  }

  /** 被打斷的回合不行動。 */
  private stunned = false

  private spendInsight(): number {
    const power = this.insight ? BALANCE.insightPower : 1
    this.insight = false
    return power
  }

  private heroAttack(events: BattleEvent[]): void {
    const power = this.spendInsight()
    const braced = this.intent === 'brace'
    this.hit('hero', power, power > 1, braced, events)
    this.addQi(BALANCE.qiAttack)
    if (braced && !this.result) this.hit('enemy', BALANCE.counterPower, false, false, events, true)
  }

  private enemyAct(guarding: boolean, events: BattleEvent[]): void {
    if (this.stunned) {
      this.stunned = false
      return
    }
    const intent = this.intent
    if (intent === 'brace') {
      events.push({ kind: 'brace' })
      return
    }
    if (intent === 'charge') {
      events.push({ kind: 'charge' })
      this.intent = 'heavy'
      return
    }
    const heavy = intent === 'heavy'
    this.hit('enemy', heavy ? BALANCE.heavyPower : 1, heavy, guarding, events)
    if (heavy && guarding && !this.result) {
      this.insight = true
      this.addQi(BALANCE.qiInsight)
      events.push({ kind: 'insight' })
    }
    this.chooseNext(intent)
  }

  /** 依敵人的習性決定下一步；不會連續蓄力或連續架盾。 */
  private chooseNext(previous: Intent): void {
    const ai = this.enemy.def.ai ?? { charge: 0, brace: 0 }
    const charge = previous === 'heavy' ? 0 : ai.charge
    const brace = previous === 'brace' ? 0 : ai.brace
    const roll = this.rng()
    this.intent = roll < charge ? 'charge' : roll < charge + brace ? 'brace' : 'strike'
  }

  private hit(by: Side, power: number, strong: boolean, guarded: boolean, events: BattleEvent[], counter = false): void {
    const from = by === 'hero' ? this.hero : this.enemy
    const to = by === 'hero' ? this.enemy : this.hero
    const spread = 1 + (this.rng() * 2 - 1) * BALANCE.variance
    // 看錯預告的代價不能靠堆防禦抵銷：敵人的重擊與反擊無視防禦
    const armor = by === 'enemy' && (strong || counter) ? 0 : to.stats.def / 2
    const raw = from.stats.atk * power * spread - armor
    const taken = !guarded ? 1 : by === 'hero' ? BALANCE.braceTaken : BALANCE.guardTaken
    const damage = Math.max(1, Math.round(raw * taken))
    to.hp = Math.max(0, to.hp - damage)
    events.push({ kind: 'hit', by, damage, hp: to.hp, strong, guarded, ...(counter ? { counter } : {}) })
    if (to.hp === 0) this.result = by === 'hero' ? 'win' : 'lose'
  }
}

function itemOf(command: Command): ItemDef | undefined {
  return command.startsWith('item:') ? ITEMS[command.slice(5)] : undefined
}

/** 自動行走時的打法，也是平衡測試中「看懂預告的玩家」。不會擅自用掉玩家的道具。 */
export function readTheEnemy(battle: Battle): Command {
  const { intent, hero } = battle
  const danger = hero.hp / hero.stats.hp
  if (intent !== 'heavy' && danger < 0.45 && battle.can('renew')) return 'renew'
  // 重擊通常值得防（換看破）；快撐不住時直接打斷
  if (intent === 'heavy') return danger < 0.25 && battle.can('disrupt') ? 'disrupt' : 'defend'
  if (intent === 'brace') return battle.can('disrupt') ? 'disrupt' : 'defend'
  return 'attack'
}

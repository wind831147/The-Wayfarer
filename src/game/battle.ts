import { EQUIPMENT } from '../content/equipment.ts'
import { SKILLS, type SkillDef } from '../content/skills.ts'
import type { CharacterDef, Stats } from '../content/types.ts'

/** attack、defend、flee，或技能 id。 */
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
  | { kind: 'heal'; amount: number; hp: number }
  /** 敵人的行動被打斷。 */
  | { kind: 'broken' }
  | { kind: 'end'; result: Result }

/** 平衡用的數值都集中在這裡。 */
export const BALANCE = {
  heavyPower: 3.1,
  insightPower: 2,
  guardTaken: 0.25,
  /** 攻擊架盾的敵人：傷害比例與反擊威力。 */
  braceTaken: 0.25,
  counterPower: 1.3,
  variance: 0.1,
  qiMax: 5,
  qiStart: 1,
  qiAttack: 1,
  qiGuard: 1,
  qiInsight: 2,
}

export interface Fighter { def: CharacterDef; stats: Stats; hp: number }

/** 開戰時主角的狀態；不給則以滿血的初始能力開戰。 */
export interface HeroState { stats: Stats; hp: number; skills: string[] }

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
    this.skills = (state?.skills ?? (hero.skills ?? []).filter((s) => s.level === 1).map((s) => s.id)).map((id) => SKILLS[id])
  }

  get commands(): Command[] {
    return ['attack', 'defend', ...this.skills.map((s) => s.id), 'flee']
  }

  can(command: Command): boolean {
    if (this.result || !this.commands.includes(command)) return false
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
      const amount = Math.min(this.hero.stats.hp - this.hero.hp, Math.round(this.hero.stats.hp * effect.ratio))
      this.hero.hp += amount
      events.push({ kind: 'heal', amount, hp: this.hero.hp })
      return
    }
    const interrupted = this.intent !== 'strike'
    this.hit('hero', effect.power * this.spendInsight(), true, false, events)
    if (this.result || !interrupted) return
    events.push({ kind: 'broken' })
    this.intent = 'strike'
    this.stunned = true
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
    const raw = from.stats.atk * power * spread - to.stats.def / 2
    const taken = !guarded ? 1 : by === 'hero' ? BALANCE.braceTaken : BALANCE.guardTaken
    const damage = Math.max(1, Math.round(raw * taken))
    to.hp = Math.max(0, to.hp - damage)
    events.push({ kind: 'hit', by, damage, hp: to.hp, strong, guarded, ...(counter ? { counter } : {}) })
    if (to.hp === 0) this.result = by === 'hero' ? 'win' : 'lose'
  }
}

/** 自動行走時的打法，也是平衡測試中「看懂預告的玩家」。 */
export function readTheEnemy(battle: Battle): Command {
  const { intent, hero } = battle
  const danger = hero.hp / hero.stats.hp
  if (intent !== 'heavy' && danger < 0.45 && battle.can('renew')) return 'renew'
  // 重擊通常值得防（換看破）；快撐不住時直接打斷
  if (intent === 'heavy') return danger < 0.25 && battle.can('disrupt') ? 'disrupt' : 'defend'
  if (intent === 'brace') return battle.can('disrupt') ? 'disrupt' : 'defend'
  return 'attack'
}

import { type CharacterDef, effectiveStats, type Intent, type MatchDef } from '../characters/index.ts'
import { type Bag, type ItemDef, ITEMS, takeFrom } from '../items/index.ts'
import { type SkillDef, SKILLS } from '../skills/index.ts'
import { BALANCE } from './balance.ts'
import type { BattleEvent, Command, Fighter, HeroState, Result, Side } from './types.ts'

/** 照某一場的規則開打：能力、出招用那一場的，人還是場上的這兩個。 */
export function matchBattle(hero: CharacterDef, foe: CharacterDef, match: MatchDef, rng?: () => number): Battle {
  const { stats, skills, hp = 1, qi } = match.hero
  return new Battle(hero, { ...foe, ...match.foe, equipment: {} }, rng, { stats, skills, hp: Math.round(stats.hp * hp), qi })
}

/** 回合制戰鬥規則（不含畫面）。每次 act 走完一回合，回傳依序發生的事。 */
export class Battle {
  readonly hero: Fighter
  readonly enemy: Fighter
  readonly skills: SkillDef[]
  /** 攜帶的道具；使用時直接扣除傳入的背包。 */
  readonly bag: Bag
  intent: Intent
  /** 頭目目前的階段與招式位置。 */
  phase = 0
  private step = 0
  /** 第幾回合，第一回合是 1。 */
  round = 0
  private snapped = false
  /** 沒防住而挨了幾次重擊。 */
  private heavies = 0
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
    this.intent = enemy.phases?.[0].pattern[0] ?? 'strike' // 一般敵人第一回合固定普攻，讓玩家先看懂
    this.bag = state?.bag ?? {}
    this.qi = state?.qi ?? BALANCE.qiStart
    this.skills = (state?.skills ?? (hero.skills ?? []).filter((s) => s.level === 1).map((s) => s.id)).map((id) => SKILLS[id])
  }

  get commands(): Command[] {
    if (this.enemy.def.bout) return ['attack', 'defend', ...this.skills.map((s) => s.id)]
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
    this.round++
    const { bout } = this.enemy.def
    const skill = this.skills.find((s) => s.id === command)
    const guarding = command === 'defend'
    // 防禦與技能一定先生效；普通攻擊依速度決定先後
    if (guarding) {
      events.push({ kind: 'guard' })
      this.addQi(BALANCE.qiGuard)
    }
    // 加重的攻擊照攻擊的規則走：會被架住，也會被重擊撞飛
    const strike = skill?.effect.kind === 'strike' ? skill.effect.power : command === 'attack' ? 1 : null
    if (skill) this.useSkill(skill, events)
    const item = itemOf(command)
    if (item) this.useItem(item, events)
    if (strike !== null) {
      // 架盾在整個回合都有效，與速度無關
      const bracing = this.intent === 'brace'
      const { phase } = this
      if (bracing) this.enemyAct(false, events)
      // 比武時硬拚重擊：先被撞飛，自己那一下根本沒打到
      const crushed = !!bout && !bout.trades && this.intent === 'heavy'
      if (crushed) {
        this.enemyAct(false, events)
        return this.close(events)
      }
      const heroFirst = bracing || !!bout || this.hero.stats.spd >= this.enemy.stats.spd
      if (heroFirst) this.heroAttack(strike, !skill, events)
      if (!this.result && !bracing) this.enemyAct(false, events)
      if (!heroFirst && !this.result) this.heroAttack(strike, !skill, events)
      if (bracing && this.phase === phase) this.chooseNext('brace')
    } else if (!this.result) {
      if (bout && !this.stunned) this.changePhase(events)
      const bracing = this.intent === 'brace' && !this.stunned
      this.enemyAct(guarding, events)
      if (bracing) this.chooseNext('brace')
    }
    return this.close(events)
  }

  private close(events: BattleEvent[]): BattleEvent[] {
    const { bout } = this.enemy.def
    this.stunned = false // 打斷與變招只影響當回合
    const called = !!bout?.limit && !this.result && this.round >= bout.limit
    if (called) this.result = bout.judged && this.left(this.hero) >= this.left(this.enemy) ? 'win' : 'lose'
    const hits = events.some((e) => e.kind === 'hit' && e.by === 'hero')
    if (bout?.snapAt && !this.snapped && (this.result || (hits && this.left(this.enemy) <= bout.snapAt))) {
      this.snapped = true
      events.push({ kind: 'snap' })
    }
    if (this.result) events.push({ kind: 'end', result: this.result, ...(called ? { called } : {}) })
    return events
  }

  private left({ hp, stats }: Fighter): number {
    return hp / stats.hp
  }

  private addQi(n: number): void {
    this.qi = Math.min(BALANCE.qiMax, this.qi + n)
  }

  private useSkill(skill: SkillDef, events: BattleEvent[]): void {
    this.qi -= skill.cost
    events.push({ kind: 'skill', name: skill.name })
    const { effect } = skill
    if (effect.kind === 'strike') return
    if (effect.kind === 'heal') {
      this.heal(Math.round(this.hero.stats.hp * effect.ratio), events)
      return
    }
    const interrupted = this.intent !== 'strike'
    const open = this.intent === 'open' ? this.enemy.def.bout!.openPower : 1
    this.hit('hero', effect.power * open * this.spendInsight(), true, false, events)
    if (this.result || this.changePhase(events) || !interrupted) return
    events.push({ kind: 'broken' })
    this.stunned = true
    this.chooseNext(this.intent, true)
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

  /** 體力降到門檻時變招；一擊跨過多個門檻會直接進入最後一個。 */
  private changePhase(events: BattleEvent[]): boolean {
    const { phases } = this.enemy.def
    if (!phases) return false
    const ratio = this.enemy.hp / this.enemy.stats.hp
    const next = phases.findLastIndex((p) => ratio <= p.from || (p.round !== undefined && this.round >= p.round))
    if (next <= this.phase) return false
    this.phase = next
    this.step = 0
    this.intent = phases[next].pattern[0]
    this.stunned = true
    events.push({ kind: 'phase', index: next, line: phases[next].line ?? '' })
    return true
  }

  /** 被打斷或變招的回合不行動。 */
  private stunned = false

  private spendInsight(): number {
    const power = this.insight ? BALANCE.insightPower : 1
    this.insight = false
    return power
  }

  private heroAttack(strike: number, gains: boolean, events: BattleEvent[]): void {
    const power = strike * this.spendInsight() * (this.intent === 'open' ? this.enemy.def.bout!.openPower : 1)
    const braced = this.intent === 'brace'
    this.hit('hero', power, power > 1, braced, events)
    if (gains) this.addQi(BALANCE.qiAttack)
    if (this.result || this.changePhase(events)) return
    if (braced) this.hit('enemy', this.enemy.def.bout?.counterPower ?? BALANCE.counterPower, false, false, events, true)
  }

  private enemyAct(guarding: boolean, events: BattleEvent[]): void {
    if (this.stunned) return
    const intent = this.intent
    if (intent === 'brace') {
      events.push({ kind: 'brace' })
      return
    }
    if (intent === 'charge') {
      events.push({ kind: 'charge' })
      this.chooseNext('charge')
      return
    }
    if (intent === 'open') {
      this.chooseNext('open')
      return
    }
    const heavy = intent === 'heavy'
    const { bout } = this.enemy.def
    if (heavy && !guarding) this.heavies++
    const mercy = heavy && bout?.mercyFrom && this.heavies >= bout.mercyFrom ? 0.5 : 1
    this.hit('enemy', (heavy ? bout?.heavyPower ?? BALANCE.heavyPower : 1) * mercy, heavy, guarding, events)
    if (heavy && guarding && !this.result && !bout) {
      this.insight = true
      this.addQi(BALANCE.qiInsight)
      events.push({ kind: 'insight' })
    }
    this.chooseNext(intent)
    // 接住了，他就收不回來：下一個動作換成站不穩
    if (heavy && guarding && bout) this.intent = 'open'
  }

  /** 決定下一步。頭目照招式表；一般敵人依習性隨機，但不會連續蓄力或連續架盾。 */
  private chooseNext(previous: Intent, broken = false): void {
    const { phases } = this.enemy.def
    if (phases) {
      const { pattern } = phases[this.phase]
      // 站穩以後不甘心，從頭再來一次
      if (previous === 'open') this.step = -1
      const from = this.step
      do this.step = (this.step + 1) % pattern.length
      // 蓄力被打斷，後面接的重擊也一併取消
      while (broken && previous === 'charge' && pattern[this.step] === 'heavy' && this.step !== from)
      this.intent = pattern[this.step]
      return
    }
    if (broken || previous === 'charge') {
      this.intent = broken ? 'strike' : 'heavy'
      return
    }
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

import type { Intent } from '../characters/index.ts'
import { readTheEnemy } from './auto-play.ts'
import { Battle } from './battle.ts'
import type { BattleEvent, Command, Side } from './types.ts'

const TIMING: Record<BattleEvent['kind'], { length: number; impact: number }> = {
  hit: { length: 0.75, impact: 0.28 },
  guard: { length: 0.3, impact: 0.1 },
  charge: { length: 0.8, impact: 0.3 },
  brace: { length: 0.6, impact: 0.2 },
  insight: { length: 0.75, impact: 0.1 },
  skill: { length: 0.55, impact: 0.1 },
  item: { length: 0.55, impact: 0.1 },
  heal: { length: 0.8, impact: 0.15 },
  qi: { length: 0.7, impact: 0.15 },
  broken: { length: 0.75, impact: 0.1 },
  phase: { length: 1.9, impact: 0.5 },
  end: { length: 0.9, impact: 0.1 },
}
const LUNGE = 3.1
const AUTO_THINK = 0.4

export interface Pose { x: number; scaleX: number; scaleY: number; flash: number }
export interface Popup { side: Side; text: string; tone: 'damage' | 'strong' | 'guarded' | 'insight' | 'heal' }

/** 把一回合的事件攤成時間軸：何時衝刺、何時扣血、何時輪到玩家（不含渲染）。 */
export class BattleScene {
  readonly battle: Battle
  readonly shown: Record<Side, number>
  /** 畫面上的敵人架勢與氣；規則會先算完整回合，演出要慢慢跟上。 */
  intent: Intent
  qi: number
  phase = 0
  finished = false
  guarding = false
  onPopup: (popup: Popup) => void = () => {}
  private queue: BattleEvent[] = []
  private current: BattleEvent | null = null
  private t = 0
  private applied = false
  private idle = 0

  constructor(battle: Battle) {
    this.battle = battle
    this.shown = { hero: battle.hero.hp, enemy: battle.enemy.hp }
    this.intent = battle.intent
    this.qi = battle.qi
  }

  /** 是否正在等玩家下指令。 */
  get awaiting(): boolean {
    return !this.current && !this.queue.length && !this.battle.result
  }

  get message(): string {
    const enemy = this.battle.enemy.def.name
    const e = this.current
    if (e?.kind === 'hit') {
      const who = e.by === 'hero' ? this.battle.hero.def.name : enemy
      if (e.counter) return `${enemy}用盾反擊！`
      return e.strong ? `${who}使出強力一擊！` : `${who}攻擊`
    }
    if (e?.kind === 'guard') return '擺出防禦架勢'
    if (e?.kind === 'charge') return `${enemy}正在蓄力……`
    if (e?.kind === 'insight') return '看破！下一次攻擊威力加倍'
    if (e?.kind === 'brace') return `${enemy}架起了盾`
    if (e?.kind === 'skill') return `使出${e.name}！`
    if (e?.kind === 'item') return `使用了${e.name}`
    if (e?.kind === 'qi') return `氣增加了 ${e.amount}`
    if (e?.kind === 'heal') return `體力回復了 ${e.amount}`
    if (e?.kind === 'broken') return `${enemy}的架勢被打斷了！`
    if (e?.kind === 'phase') return `${enemy}${e.line}`
    if (e?.kind === 'end') return e.result === 'win' ? `擊退了${enemy}` : e.result === 'fled' ? '拔腿就跑！' : '眼前一黑……'
    if (this.battle.intent === 'heavy') return '重擊要來了！防禦可以看破它'
    if (this.battle.intent === 'brace') return `${enemy}要架盾了，貿然攻擊會被反擊`
    if (this.battle.intent === 'charge') return `${enemy}準備蓄力，是進攻的機會`
    return this.battle.insight ? '下一次攻擊威力加倍' : '要怎麼做？'
  }

  command(c: Command): void {
    if (!this.awaiting || !this.battle.can(c)) return
    this.guarding = c === 'defend'
    this.qi -= this.battle.skills.find((s) => s.id === c)?.cost ?? 0
    this.queue = this.battle.act(c)
    this.idle = 0
  }

  update(dt: number, auto: boolean): void {
    if (this.finished) return
    if (this.awaiting) {
      this.guarding = false
      this.idle += dt
      if (auto && this.idle >= AUTO_THINK) this.command(readTheEnemy(this.battle))
      return
    }
    if (!this.current) {
      this.current = this.queue.shift()!
      this.t = 0
      this.applied = false
    }
    this.t += dt
    const { length, impact } = TIMING[this.current.kind]
    if (!this.applied && this.t >= impact) {
      this.applied = true
      this.impact(this.current)
    }
    if (this.t < length) return
    if (this.current.kind === 'end') this.finished = true
    this.current = null
    if (this.queue.length) return
    this.intent = this.battle.intent
    this.qi = this.battle.qi
  }

  private impact(e: BattleEvent): void {
    if (e.kind === 'hit') {
      const side: Side = e.by === 'hero' ? 'enemy' : 'hero'
      this.shown[side] = e.hp
      this.onPopup({ side, text: String(e.damage), tone: e.guarded ? 'guarded' : e.strong ? 'strong' : 'damage' })
    } else if (e.kind === 'heal') {
      this.shown.hero = e.hp
      this.onPopup({ side: 'hero', text: `+${e.amount}`, tone: 'heal' })
    } else if (e.kind === 'qi') {
      this.qi += e.amount
      this.onPopup({ side: 'hero', text: `氣 +${e.amount}`, tone: 'insight' })
    } else if (e.kind === 'phase') {
      this.intent = 'strike'
      this.phase = e.index
    } else if (e.kind === 'broken') {
      this.intent = 'strike'
      this.onPopup({ side: 'enemy', text: '打斷', tone: 'insight' })
    } else if (e.kind === 'insight') this.onPopup({ side: 'hero', text: '看破', tone: 'insight' })
  }

  /** 目前姿勢；x 為朝對手方向的位移（格）。 */
  pose(side: Side): Pose {
    const pose: Pose = { x: 0, scaleX: 1, scaleY: 1, flash: 0 }
    const e = this.current
    if (side === 'hero' && this.guarding) Object.assign(pose, { x: -0.2, scaleX: 1.12, scaleY: 0.84 })
    // 重擊前維持膨脹，不看文字也知道危險
    if (side === 'enemy' && this.intent === 'heavy') Object.assign(pose, { scaleX: 1.18, scaleY: 1.22 })
    if (side === 'enemy' && this.intent === 'brace') Object.assign(pose, { scaleX: 1.2, scaleY: 0.72 })
    if (!e) return pose
    const { length, impact } = TIMING[e.kind]
    const after = Math.max(0, (this.t - impact) / (length - impact))
    if (e.kind === 'hit') {
      if (e.by === side) {
        const reach = this.t < impact ? (this.t / impact) ** 2 : (1 - after) ** 2
        pose.x += reach * LUNGE
      } else if (this.t >= impact) {
        const power = e.guarded ? 0.3 : e.strong ? 1.5 : 1
        pose.x += Math.sin(this.t * 55) * 0.16 * power * (1 - after) - 0.25 * power * (1 - after)
        pose.flash = (1 - after) * (e.guarded ? 0.3 : 1)
      }
    } else if (e.kind === 'charge' && side === 'enemy') {
      const k = Math.min(1, this.t / length)
      pose.x = Math.sin(this.t * 40) * 0.05
      pose.scaleX = 1 + k * 0.18
      pose.scaleY = 1 + k * 0.22
    } else if (e.kind === 'broken' && side === 'enemy') pose.x = -0.4 * (1 - after) + Math.sin(this.t * 45) * 0.08 * (1 - after)
    else if (e.kind === 'phase' && side === 'enemy') {
      const k = this.t < impact ? this.t / impact : 1 - after
      pose.x = Math.sin(this.t * 50) * 0.07 * k
      pose.scaleX = 1 + k * 0.16
      pose.scaleY = 1 + k * 0.16
      pose.flash = k
    } else if (e.kind === 'end' && e.result === 'fled') {
      if (side === 'hero') pose.x = -4 * Math.min(1, this.t / length)
    } else if ((e.kind === 'insight' || e.kind === 'skill' || e.kind === 'heal' || e.kind === 'qi') && side === 'hero') pose.flash = (1 - after) * 0.6
    else if (e.kind === 'end' && (e.result === 'win' ? 'enemy' : 'hero') === side) {
      const k = Math.min(1, this.t / 0.6)
      pose.scaleX = 1 + k * 0.4
      pose.scaleY = Math.max(0.05, 1 - k)
    }
    return pose
  }
}

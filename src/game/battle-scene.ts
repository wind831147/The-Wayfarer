import { Battle, readTheEnemy, type BattleEvent, type Command, type Side } from './battle.ts'

const TIMING: Record<BattleEvent['kind'], { length: number; impact: number }> = {
  hit: { length: 0.75, impact: 0.28 },
  guard: { length: 0.3, impact: 0.1 },
  charge: { length: 0.8, impact: 0.3 },
  insight: { length: 0.75, impact: 0.1 },
  end: { length: 0.9, impact: 0.1 },
}
const LUNGE = 3.1
const AUTO_THINK = 0.4

export interface Pose { x: number; scaleX: number; scaleY: number; flash: number }
export interface Popup { side: Side; text: string; tone: 'damage' | 'strong' | 'guarded' | 'insight' }

/** 把一回合的事件攤成時間軸：何時衝刺、何時扣血、何時輪到玩家（不含渲染）。 */
export class BattleScene {
  readonly battle: Battle
  readonly shown: Record<Side, number>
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
      return e.strong ? `${who}使出強力一擊！` : `${who}攻擊`
    }
    if (e?.kind === 'guard') return '擺出防禦架勢'
    if (e?.kind === 'charge') return `${enemy}正在蓄力……`
    if (e?.kind === 'insight') return '看破！下一次攻擊威力加倍'
    if (e?.kind === 'end') return e.result === 'win' ? `擊退了${enemy}` : '眼前一黑……'
    if (this.battle.intent === 'heavy') return '重擊要來了！防禦可以看破它'
    if (this.battle.intent === 'charge') return `${enemy}準備蓄力，是進攻的機會`
    return this.battle.insight ? '下一次攻擊威力加倍' : '要怎麼做？'
  }

  command(c: Command): void {
    if (!this.awaiting) return
    this.guarding = c === 'defend'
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
  }

  private impact(e: BattleEvent): void {
    if (e.kind === 'hit') {
      const side: Side = e.by === 'hero' ? 'enemy' : 'hero'
      this.shown[side] = e.hp
      this.onPopup({ side, text: String(e.damage), tone: e.guarded ? 'guarded' : e.strong ? 'strong' : 'damage' })
    } else if (e.kind === 'insight') this.onPopup({ side: 'hero', text: '看破', tone: 'insight' })
  }

  /** 目前姿勢；x 為朝對手方向的位移（格）。 */
  pose(side: Side): Pose {
    const pose: Pose = { x: 0, scaleX: 1, scaleY: 1, flash: 0 }
    const e = this.current
    if (side === 'hero' && this.guarding) Object.assign(pose, { x: -0.2, scaleX: 1.12, scaleY: 0.84 })
    // 重擊前維持膨脹，不看文字也知道危險
    if (side === 'enemy' && this.battle.intent === 'heavy' && !(e?.kind === 'charge')) Object.assign(pose, { scaleX: 1.18, scaleY: 1.22 })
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
    } else if (e.kind === 'insight' && side === 'hero') pose.flash = (1 - after) * 0.6
    else if (e.kind === 'end' && (e.result === 'win' ? 'enemy' : 'hero') === side) {
      const k = Math.min(1, this.t / 0.6)
      pose.scaleX = 1 + k * 0.4
      pose.scaleY = Math.max(0.05, 1 - k)
    }
    return pose
  }
}

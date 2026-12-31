import type { Intent } from '../characters/index.ts'
import { readTheEnemy } from './auto-play.ts'
import { Battle } from './battle.ts'
import { BoutTalk } from './bout.ts'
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
  verdict: { length: 1.7, impact: 0.05 },
  snap: { length: 0.7, impact: 0.05 },
  end: { length: 0.9, impact: 0.1 },
}
const LUNGE = 3.1
/** 比武時對手每個動作往前站多少（格）：看腳就分得出來，而且「腳先動了」一定是往前。 */
const FOOTING: Record<Intent, number> = { strike: 0.5, charge: -0.35, heavy: 0.6, brace: 0, open: 0.75 }
const AUTO_THINK = 0.4
/** 不寫字的比武：寫招名要多久，打中時停住多久（秒）。 */
const NAMING = 1.05
/** 這種打法不停下來讀字，一來一往要接得上。 */
const QUICK: Partial<typeof TIMING> = { hit: { length: 0.62, impact: 0.24 }, charge: { length: 0.45, impact: 0.2 }, brace: { length: 0.4, impact: 0.15 }, skill: { length: NAMING, impact: 0.05 }, verdict: { length: 0.22, impact: 0.05 }, phase: { length: 0.8, impact: 0.2 } }
const [STOP, BIG_STOP] = [0.05, 0.14]

/** 比武時的身體：站好、腳先動、往後拉、壓過來、站不穩、出手、擋、坐倒。 */
export type Stance = 'idle' | 'step' | 'windup' | 'press' | 'open' | 'strike' | 'guard' | 'down' | 'burst' | 'breathe'
export interface Pose { x: number; scaleX: number; scaleY: number; flash: number; stance: Stance }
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
  /** 比武時對手喊話。 */
  onShout: (text: string) => void = () => {}
  /** 寫招名的那一刻。 */
  onMove: (skill: string, name: string) => void = () => {}
  /** 打中的那一刻；big 是招式或重擊。 */
  onStrike: (strike: { by: Side; big: boolean; guarded: boolean }) => void = () => {}
  /** 兵器斷掉的那一刻。 */
  onSnap: () => void = () => {}
  /** 不寫字的比武，用仙俠式的版面與演出。 */
  readonly grand: boolean
  /** 打中時整個停住還剩幾秒。 */
  private stop = 0
  private readonly talk: BoutTalk | null
  /** 這一回合的結果，還沒輪到玩家之前一直留著。 */
  private verdict = ''
  /** 玩家這一回合按了什麼。 */
  move: Command | null = null
  /** 玩家下指令時看到的動作。 */
  private asked: Intent
  private greeted = false
  private queue: BattleEvent[] = []
  private current: BattleEvent | null = null
  private t = 0
  private applied = false
  private idle = 0
  /** 比武時對手站的位置，慢慢移過去。 */
  private footing = 0

  constructor(battle: Battle) {
    this.battle = battle
    this.shown = { hero: battle.hero.hp, enemy: battle.enemy.hp }
    this.intent = this.asked = battle.intent
    this.qi = battle.qi
    const { bout } = battle.enemy.def
    this.talk = bout ? new BoutTalk(bout) : null
    this.grand = !!bout?.wordless
  }

  /** 是否正在等玩家下指令。 */
  get awaiting(): boolean {
    return !this.current && !this.queue.length && !this.battle.result
  }

  /** 正在寫招名：四周暗下來，鏡頭推近。 */
  get naming(): boolean {
    return this.grand && this.current?.kind === 'skill'
  }

  private timing(e: BattleEvent): { length: number; impact: number } {
    return (this.grand && QUICK[e.kind]) || TIMING[e.kind]
  }

  /** 比武時大字寫的：對手的動作，直到這一回合的結果出來才換掉，中間不留白。 */
  get tell(): { text: string; result: boolean } {
    if (!this.awaiting && this.verdict) return { text: this.verdict, result: true }
    return { text: this.battle.enemy.def.bout?.tells[this.awaiting ? this.intent : this.asked] ?? '', result: false }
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
    this.move = c
    this.qi -= this.battle.skills.find((s) => s.id === c)?.cost ?? 0
    this.verdict = ''
    this.asked = this.intent
    const { intent } = this.battle
    this.queue = this.battle.act(c)
    if (this.talk) {
      const verdict: BattleEvent = { kind: 'verdict', ...this.talk.judge(intent, c, this.queue) }
      const over = this.queue.at(-1)?.kind === 'end' ? 1 : 0
      this.queue.splice(this.queue.length - over, 0, verdict)
    }
    this.idle = 0
  }

  update(dt: number, auto: boolean): void {
    if (this.finished) return
    if (this.talk && !this.greeted) {
      this.greeted = true
      this.shout(this.talk.open())
    }
    if (this.talk) this.footing += (this.foothold - this.footing) * Math.min(1, dt * 14)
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
    if (this.stop > 0) { this.stop -= dt; return }
    this.t += dt
    const { length, impact } = this.timing(this.current)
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
    if (!this.battle.result) this.shout(this.talk?.brag(this.intent) ?? null)
  }

  private get foothold(): number {
    const e = this.current
    if (e?.kind === 'phase') return -0.7
    if (e && this.applied && (e.kind === 'verdict' || e.kind === 'end')) return this.intent === 'charge' ? FOOTING.charge : 0
    return FOOTING[this.intent]
  }

  private shout(text: string | null): void {
    if (text) this.onShout(text)
  }

  private impact(e: BattleEvent): void {
    if (e.kind === 'hit') {
      const side: Side = e.by === 'hero' ? 'enemy' : 'hero'
      this.shown[side] = e.hp
      if (this.grand) {
        const big = e.strong || (e.by === 'hero' && this.move !== 'attack')
        this.stop = big && !e.guarded ? BIG_STOP : STOP
        this.onStrike({ by: e.by, big, guarded: e.guarded })
      }
      this.onPopup({ side, text: String(e.damage), tone: e.guarded ? 'guarded' : e.strong ? 'strong' : 'damage' })
    } else if (e.kind === 'heal') {
      this.shown.hero = e.hp
      this.onPopup({ side: 'hero', text: `+${e.amount}`, tone: 'heal' })
    } else if (e.kind === 'skill') {
      if (this.grand) this.onMove(this.move!, e.name)
    } else if (e.kind === 'qi') {
      this.qi += e.amount
      this.onPopup({ side: 'hero', text: `氣 +${e.amount}`, tone: 'insight' })
    } else if (e.kind === 'phase') {
      this.intent = 'strike'
      this.phase = e.index
    } else if (e.kind === 'snap') this.onSnap()
    else if (e.kind === 'broken') {
      this.intent = 'strike'
      this.onPopup({ side: 'enemy', text: '打斷', tone: 'insight' })
    } else if (e.kind === 'verdict') {
      this.verdict = e.text
      this.shout(e.shout)
    } else if (e.kind === 'insight') this.onPopup({ side: 'hero', text: '看破', tone: 'insight' })
  }

  /** 目前姿勢；x 為朝對手方向的位移（格）。 */
  pose(side: Side): Pose {
    if (this.talk) return this.boutPose(side)
    const pose: Pose = { x: 0, scaleX: 1, scaleY: 1, flash: 0, stance: 'idle' }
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

  /** 比武的身體語言：不靠變大變小，靠身體往哪傾、兵器在哪裡。 */
  private boutPose(side: Side): Pose {
    const pose: Pose = { x: 0, scaleX: 1, scaleY: 1, flash: 0, stance: 'idle' }
    const e = this.current
    if (side === 'hero') pose.stance = this.guarding ? 'guard' : 'idle'
    else pose.stance = ({ strike: 'step', charge: 'windup', heavy: 'press', brace: 'guard', open: 'open' } as const)[this.intent]
    if (side === 'enemy') pose.x = this.footing
    if (!e) return pose
    const { length, impact } = this.timing(e)
    const after = Math.max(0, (this.t - impact) / (length - impact))
    if (e.kind === 'hit') {
      if (e.by === side) {
        const reach = this.t < impact ? (this.t / impact) ** 2 : (1 - after) ** 2
        pose.x += reach * (BOUT_LUNGE * (e.strong ? 1.15 : 1) - pose.x)
        pose.stance = side === 'hero' && this.move === 'disrupt' ? 'burst' : 'strike'
      } else if (this.t >= impact) {
        const power = e.guarded ? 0.35 : e.strong ? 2.6 : 0.8
        pose.x += -0.45 * power * Math.sin(Math.PI * Math.min(1, after * 1.1)) + Math.sin(this.t * 55) * 0.06 * power * (1 - after)
        pose.flash = (1 - after) * (e.guarded ? 0.25 : 0.8)
      }
    } else if (e.kind === 'verdict' && side === 'enemy') {
      // 說結果的時候，他還停在剛剛的樣子；換成下一個動作要等輪到玩家
      pose.stance = this.intent === 'charge' ? 'windup' : 'idle'
    } else if (e.kind === 'phase' && side === 'enemy') {
      pose.stance = 'idle'
    } else if (side === 'hero' && this.naming && this.move !== 'renew') pose.stance = this.move === 'surge' ? 'press' : 'step'
    else if (side === 'hero' && this.move === 'renew' && (e.kind === 'skill' || e.kind === 'heal')) pose.stance = 'breathe'
    else if (e.kind === 'end' && !e.called && (e.result === 'win' ? 'enemy' : 'hero') === side) pose.stance = 'down'
    return pose
  }
}
const BOUT_LUNGE = 3.2

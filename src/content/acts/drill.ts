import type { ActFloor, Activity, Controls } from './activity.ts'
import type { Step } from './types.ts'

type DrillStep = Extract<Step, { do: 'drill' }>

/** 結果那句話停多久。玩家是在這裡學會的，不能太快。 */
export const DRILL_HOLD = 1.9

/** 原地對練：看描述，選攻擊或防禦。怎麼選都走得完。 */
export class Drill implements Activity {
  private readonly floor: ActFloor
  private readonly step: DrillStep
  private i = 0
  private bumps = 0
  private spilled = false

  constructor(floor: ActFloor, step: DrillStep) {
    this.floor = floor
    this.step = step
    this.ask()
  }

  private ask(): void {
    const { tell, foe } = this.step.rounds[this.i]
    this.floor.drill = { tell, foe, result: null, choice: null, bumped: false, time: 0 }
    this.floor.hero.pose = 'stand'
  }

  update(dt: number, { choice }: Controls): boolean {
    const { floor, step } = this
    const panel = floor.drill!
    const round = step.rounds[this.i]
    if (!panel.choice) {
      if (!choice) return false
      const { bump, again, text } = choice === 'attack' ? round.attack : { ...round.defend, bump: false, again: undefined }
      floor.drill = { ...panel, choice, bumped: !!bump, result: (bump && this.bumps ? again : undefined) ?? text }
      floor.hero.pose = choice === 'defend' ? 'guard' : 'lunge'
      floor.sounds.push(bump ? 'bump' : choice === 'attack' || round.foe === 'swing' ? 'knock' : 'swish')
      if (bump) this.bumps++
      return false
    }
    panel.time += dt
    // 撞到以後才跌坐，先讓玩家看到額頭挨那一下
    if (panel.bumped && !this.spilled && panel.time > 0.45) {
      this.spilled = true
      floor.perform(step.spill)
    }
    if (panel.time < DRILL_HOLD) return false
    if (!(panel.choice === 'defend' && round.defend.redo)) this.i++
    if (this.i < step.rounds.length) { this.ask(); return false }
    floor.drill = null
    floor.hero.pose = 'stand'
    if (!this.spilled) floor.perform(step.clean)
    return true
  }
}

import type { ActFloor, Activity, Controls } from './activity.ts'
import type { Actor } from './actor.ts'
import { Track } from './track.ts'
import type { Step } from './types.ts'
import { inZone } from './zone.ts'

type RaceStep = Extract<Step, { do: 'race' }>

/** 比玩家的跑步慢一點點，一直跑就追得到。 */
const PACE = 6.3
/** 到轉彎處時，玩家落後超過這麼多格就等他。 */
const WAIT = 6
/** 喊的那一下停多久。 */
const CALL = 0.45
/** 玩家一直沒跟上，隔這麼久再喊一次。 */
const AGAIN = 4

/** 賽跑：對方帶路，每個轉彎回頭喊。誰先到只差一句話。 */
export class Race implements Activity {
  private readonly floor: ActFloor
  private readonly step: RaceStep
  private readonly runner: Actor
  private readonly track: Track
  private readonly calls: number[]
  private s: number
  private next = 0
  private paused = 0
  /** 對方先到了多久；還沒到是 null。 */
  private arrived: number | null = null

  constructor(floor: ActFloor, step: RaceStep) {
    this.floor = floor
    this.step = step
    this.runner = floor.actor(step.who)
    this.track = new Track(floor.map, step.route)
    this.calls = step.calls.map(([x, z]) => this.track.near(x + 0.5, z + 0.5))
    this.s = this.track.near(this.runner.x, this.runner.z)
  }

  update(dt: number, controls: Controls): boolean {
    const { floor, step, runner } = this
    floor.drive(dt, controls)
    const { x, z } = floor.hero
    this.lead(dt, this.track.near(x, z))
    if (!inZone(step.until, x, z)) return false
    // 差不多同時到的，算玩家先到
    const line = this.arrived !== null && this.arrived > 0.5 ? step.behind : step.ahead
    if (line) floor.float(step.who, line)
    runner.lookAt(x, z)
    return true
  }

  private lead(dt: number, hero: number): void {
    const { floor, step, runner, track } = this
    if (this.s >= track.length) {
      this.arrived = (this.arrived ?? 0) + dt
      runner.walker.hold()
      runner.lookAt(floor.hero.x, floor.hero.z)
      return
    }
    const call = this.calls[this.next]
    if (call !== undefined && this.s >= call) {
      if (this.paused % AGAIN < dt) {
        floor.float(step.who, step.shout)
        floor.sounds.push('shout')
      }
      this.paused += dt
      runner.walker.hold()
      runner.lookAt(floor.hero.x, floor.hero.z)
      runner.waving = true
      if (this.paused < CALL || call - hero > WAIT) return
      this.next++
      this.paused = 0
      runner.waving = false
      return
    }
    this.s = Math.min(track.length, call ?? track.length, this.s + PACE * dt)
    const at = track.at(this.s)
    Object.assign(runner.walker, { prevX: runner.x, prevZ: runner.z, ...at, moving: true })
    runner.faceForward()
  }
}

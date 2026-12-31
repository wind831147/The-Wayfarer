import type { ActFloor, Activity, Controls } from './activity.ts'
import type { Actor } from './actor.ts'
import { Track } from './track.ts'
import type { Step } from './types.ts'
import { inZone } from './zone.ts'

type RaceStep = Extract<Step, { do: 'race' }>

/** 比玩家的跑步慢一點點：玩家跑得好、會抄近路，就有機會先到。 */
const PACE = 6.3
/** 玩家落後這麼多格開始放慢，到這麼多格就停下來等。平常不停，才像在比。 */
const LAG = 9
const LOST = 15
/** 放慢時的速度，比玩家走路快一點點。 */
const STROLL = 4.6
/** 回頭喊的時候，手舉多久。 */
const CALL = 0.6
/** 玩家一直沒跟上，隔這麼久再喊一次。 */
const AGAIN = 4

/** 賽跑：對方先起跑，每個轉彎邊跑邊喊。誰先到只差一句話。 */
export class Race implements Activity {
  private readonly floor: ActFloor
  private readonly step: RaceStep
  private readonly runner: Actor
  private readonly track: Track
  private readonly calls: number[]
  private s: number
  private next = 0
  private pace = PACE
  /** 舉手的時間還剩多少，以及停下來等了多久。 */
  private waving = 0
  private waited = 0
  /** 他站在終點等了多久。 */
  private lonely = 0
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
    if (!inZone(step.until, x, z)) {
      // 他到了，玩家卻在附近找不到路：一直喊，不然會以為壞了
      if (this.arrived !== null && this.arrived > AGAIN && (this.lonely += dt) % AGAIN < dt) this.shout()
      return false
    }
    // 差不多同時到的，算玩家先到
    const line = this.arrived !== null && this.arrived > 0.3 ? step.behind : step.ahead
    if (line) floor.float(step.who, line)
    runner.lookAt(x, z)
    return true
  }

  private lead(dt: number, hero: number): void {
    const { floor, runner, track } = this
    // 和玩家同一條終點線，不是他要跑到的那一格
    if (this.arrived !== null || this.s >= track.length || inZone(this.step.until, runner.x, runner.z)) this.arrived = (this.arrived ?? 0) + dt
    if (this.s >= track.length) {
      runner.walker.hold()
      runner.waving = (this.waving -= dt) > 0
      runner.lookAt(floor.hero.x, floor.hero.z)
      return
    }
    runner.waving = (this.waving -= dt) > 0
    if (this.s >= (this.calls[this.next] ?? Infinity)) {
      this.next++
      this.shout()
    }
    const behind = this.s - hero
    if (behind > LOST) {
      if ((this.waited += dt) % AGAIN < dt) this.shout()
      runner.walker.hold()
      runner.lookAt(floor.hero.x, floor.hero.z)
      runner.waving = true
      return
    }
    this.waited = 0
    this.pace += ((behind > LAG ? STROLL : PACE) - this.pace) * Math.min(1, dt * 4)
    this.s = Math.min(track.length, this.s + this.pace * dt)
    const at = track.at(this.s)
    Object.assign(runner.walker, { prevX: runner.x, prevZ: runner.z, ...at, moving: true })
    runner.faceForward()
  }

  private shout(): void {
    const { floor, step } = this
    floor.float(step.who, step.shout)
    floor.sounds.push('shout')
    this.waving = CALL
  }
}

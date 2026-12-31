import type { ActFloor, Activity, Controls } from './activity.ts'
import type { Step } from './types.ts'

/** 就地按一下，或按住一會兒。 */
export function press(floor: ActFloor, step: Extract<Step, { do: 'press' }>): Activity {
  let held = 0
  let waited = 0
  return {
    update(dt, controls) {
      waited += dt
      if (step.hold) held = controls.hold || controls.press ? held + dt : Math.max(0, held - dt * 2)
      const done = step.hold ? held >= step.hold : controls.press
      floor.prompt = { label: step.label, ...(step.hold ? { held: Math.min(1, held / step.hold) } : {}) }
      return done || (!!step.auto && waited >= step.auto)
    },
  }
}

/** 放開方向鍵站好。進來時手還沒放開不算動。 */
export function stance(floor: ActFloor, step: Extract<Step, { do: 'stance' }>): Activity {
  let still = 0
  let settled = false
  floor.tell(step.hint, step.touch)
  return {
    update(dt, { dir }) {
      if (dir) {
        if (settled) floor.float(floor.hero.who, step.moved)
        settled = false
        still = 0
      } else {
        still += dt
        if (still > 0.3) settled = true
      }
      floor.meter = Math.min(1, still / step.seconds)
      if (still < step.seconds) return false
      floor.meter = null
      floor.tell(null)
      return true
    },
  }
}

/** 走到每座墳前倒茶，每倒一杯亮一下按鍵。最後一杯數完就結束，按鍵不留在畫面上。 */
export class Count implements Activity {
  private readonly floor: ActFloor
  private readonly step: Extract<Step, { do: 'count' }>
  private i = 0
  private phase: 'walk' | 'pour' | 'cue' = 'walk'
  private t = 0

  constructor(floor: ActFloor, step: Extract<Step, { do: 'count' }>) {
    this.floor = floor
    this.step = step
    this.go()
  }

  /** 前三杯學會怎麼數，中間就快一點；最後一杯放慢。 */
  private get quick(): boolean {
    return this.i >= 3 && this.i < this.step.spots.length - 1
  }

  private go(): void {
    this.floor.actor(this.step.who).travel([this.step.spots[this.i].at], this.quick ? POUR.quick : POUR.pace)
  }

  update(dt: number, controls: Controls): boolean {
    const { floor, step } = this
    const pourer = floor.actor(step.who)
    this.t += dt
    if (this.phase === 'walk') {
      if (!pourer.travelling) { this.enter('pour'); pourer.turn('e'); pourer.pose = 'bow' }
    } else if (this.phase === 'pour') {
      const [x, z] = step.spots[this.i].over
      floor.pour = { x: x + 0.5, z: z + 0.5, k: Math.min(1, this.t / POUR.seconds) }
      if (this.t < POUR.seconds) return false
      floor.pour = null
      floor.show(step.spots[this.i].thing)
      floor.sounds.push('pour')
      this.enter('cue')
    } else if (this.phase === 'cue') {
      if (!controls.press && this.t < (this.quick ? POUR.brief : POUR.cue)) { floor.prompt = { label: step.label }; return false }
      floor.float(floor.hero.who, step.words[this.i], true)
      pourer.pose = 'stand'
      if (++this.i === step.spots.length) return true
      this.enter('walk')
      this.go()
    }
    return false
  }

  private enter(phase: Count['phase']): void {
    this.phase = phase
    this.t = 0
  }
}

/** 數茶的節奏，單位是秒。 */
export const POUR = { pace: 3.8, quick: 5.2, seconds: 0.7, cue: 2, brief: 1.1 } as const

/** 一次呼吸的節奏，單位是秒，和倒茶一樣慢。good 是要跟對幾成才算一次。 */
export const BREATH = { grow: 2.4, shrink: 2.4, good: 0.6 } as const

/** 圓變大時按住，變小時放開。 */
export class Breathe implements Activity {
  private readonly floor: ActFloor
  private readonly times: number
  private t = 0
  private done = 0
  /** 吸、吐各跟對了幾秒。 */
  private right = { in: 0, out: 0 }

  constructor(floor: ActFloor, { times }: Extract<Step, { do: 'breathe' }>) {
    this.floor = floor
    this.times = times
    this.show()
  }

  private show(): void {
    const { floor, t } = this
    const hold = t < BREATH.grow
    const k = hold ? t / BREATH.grow : 1 - (t - BREATH.grow) / BREATH.shrink
    floor.breath = { size: 0.5 - 0.5 * Math.cos(Math.PI * k), hold, done: this.done, times: this.times }
    floor.prompt = { label: hold ? '按住　吸' : '放開　吐', held: hold ? k : 0 }
    floor.hero.pose = 'breathe'
  }

  update(dt: number, controls: Controls): boolean {
    const { floor, right } = this
    if (this.t < BREATH.grow) { if (controls.hold) right.in += dt }
    else if (!controls.hold) right.out += dt
    this.t += dt
    if (this.t >= BREATH.grow + BREATH.shrink) {
      if (right.in >= BREATH.grow * BREATH.good && right.out >= BREATH.shrink * BREATH.good) { this.done++; floor.sounds.push('breath') }
      this.right = { in: 0, out: 0 }
      this.t = 0
      if (this.done >= this.times) {
        floor.breath = floor.prompt = null
        floor.hero.pose = 'stand'
        return true
      }
    }
    this.show()
    return false
  }
}

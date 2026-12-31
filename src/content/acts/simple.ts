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
  floor.tell(step.hint)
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

/** 走到每座墳前倒茶，每倒一杯亮一下按鍵。 */
export class Count implements Activity {
  private readonly floor: ActFloor
  private readonly step: Extract<Step, { do: 'count' }>
  private i = 0
  private phase: 'walk' | 'pour' | 'cue' | 'last' = 'walk'
  private t = 0

  constructor(floor: ActFloor, step: Extract<Step, { do: 'count' }>) {
    this.floor = floor
    this.step = step
    this.go()
  }

  private go(): void {
    this.floor.actor(this.step.who).travel([this.step.spots[this.i].at], POUR.pace)
  }

  update(dt: number, controls: Controls): boolean {
    const { floor, step } = this
    const pourer = floor.actor(step.who)
    this.t += dt
    if (this.phase === 'walk') {
      if (!pourer.travelling) { this.enter('pour'); pourer.turn('n'); pourer.pose = 'bow' }
    } else if (this.phase === 'pour') {
      if (this.t < POUR.seconds) return false
      floor.show(step.spots[this.i].thing)
      floor.sounds.push('pour')
      this.enter('cue')
    } else if (this.phase === 'cue') {
      if (!controls.press && this.t < POUR.cue) { floor.prompt = { label: step.label }; return false }
      floor.float(floor.hero.who, step.words[this.i], true)
      pourer.pose = 'stand'
      if (++this.i < step.spots.length) { this.enter('walk'); this.go() } else this.enter('last')
    } else if (this.t > POUR.beat) {
      // 沒有第十二杯，按鍵卻照同樣的節奏再亮一次
      floor.prompt = { label: step.label }
      return controls.press || this.t > POUR.beat + POUR.lastCue
    }
    return false
  }

  private enter(phase: Count['phase']): void {
    this.phase = phase
    this.t = 0
  }
}

/** 數茶的節奏，單位是秒。 */
export const POUR = { pace: 3.8, seconds: 0.35, cue: 2, beat: 1.4, lastCue: 4 } as const

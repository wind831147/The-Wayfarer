import type { ActFloor, Activity, Controls } from './activity.ts'
import type { Point, Step } from './types.ts'

const REACH = 1.45
/** 跟人說話不用貼那麼近。 */
const TALK = 1.9

/** 自由走動，走近亮起來的點按一下。 */
export class Points implements Activity {
  private readonly floor: ActFloor
  private readonly step: Extract<Step, { do: 'points' }>
  private readonly used = new Set<string>()
  /** 做完了幾個一定要做的。 */
  private count = 0
  /** 點了那個東西，走到旁邊就自動按。 */
  private wanted: Point | null = null

  constructor(floor: ActFloor, step: Extract<Step, { do: 'points' }>) {
    this.floor = floor
    this.step = step
  }

  private get open(): Point[] {
    return this.step.points.filter((p) => (p.again || !this.used.has(p.id)) && (p.after ?? []).every((id) => this.used.has(id)))
  }

  /** 離主角多遠；隔著高低差就不算。 */
  private distance(p: Point): number {
    const { floor } = this
    const { hero, map } = floor
    const [x, z] = this.spot(p)
    return Math.abs(map.heightAt(x, z) - map.heightAt(hero.x, hero.z)) < 0.9 ? hero.distanceTo(x, z) : Infinity
  }

  private spot(p: Point): [number, number] {
    if (!p.who) return [p.at![0] + 0.5, p.at![1] + 0.5]
    const { x, z } = this.floor.actor(p.who)
    return [x, z]
  }

  update(dt: number, controls: Controls): boolean {
    const { floor, step } = this
    if (step.need.every((id) => this.used.has(id))) {
      floor.marks = []
      return true
    }
    if (controls.dir) this.wanted = null
    floor.drive(dt, controls)
    const near = this.nearest()
    floor.marks = this.open.filter((p) => !p.quiet).map((p) => ({ at: this.cell(p), near: p === near }))
    floor.prompt = near && { label: near.label }
    if (near && (controls.press || near === this.wanted)) this.use(near)
    return false
  }

  private nearest(): Point | null {
    let best: Point | null = null
    let bestDistance = Infinity
    for (const p of this.open) {
      const d = this.distance(p)
      if (d <= (p.who ? TALK : REACH) && d < bestDistance) { best = p; bestDistance = d }
    }
    return best
  }

  private cell(p: Point): [number, number] {
    const [x, z] = this.spot(p)
    return [Math.floor(x), Math.floor(z)]
  }

  private use(p: Point): void {
    const { floor, step } = this
    const first = !this.used.has(p.id)
    this.wanted = null
    this.used.add(p.id)
    floor.hero.walker.stop()
    const [x, z] = this.spot(p)
    if (p.who) floor.hero.lookAt(x, z)
    const extra = first && step.need.includes(p.id) ? step.tally?.[++this.count] : undefined
    floor.perform([...p.steps, ...(extra ?? [])])
  }

  /** 玩家點了畫面上的一格：點在亮點附近就走過去並且按下去。 */
  tap(x: number, z: number): [number, number] | null {
    const hit = this.open.map((p) => ({ p, d: Math.hypot(this.spot(p)[0] - x, this.spot(p)[1] - z) })).sort((a, b) => a.d - b.d)[0]
    this.wanted = hit && hit.d < 1.6 ? hit.p : null
    return this.wanted && this.cell(this.wanted)
  }
}

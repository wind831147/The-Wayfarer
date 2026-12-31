import type { ActFloor, Activity, Controls, Mark } from './activity.ts'
import type { Point, Step } from './types.ts'
import { inZone } from './zone.ts'

/** 站在旁邊一格半以內就算，不必面向；多半格是東西自己佔的。 */
const REACH = 2
/** 跟人說話再寬一點。 */
const TALK = 2.4
/** 還差幾步就按下去，自己走過去做；再遠就當作沒按到。 */
const NEARLY = 4.5

/** 光點浮在頭上多高。 */
const HEAD = 2.1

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
    const { hero, map } = this.floor
    const reach = (x: number, z: number) => (Math.abs(map.heightAt(x, z) - map.heightAt(hero.x, hero.z)) < 0.9 ? hero.distanceTo(x, z) : Infinity)
    const { x, z } = this.over(p)
    return Math.min(reach(...this.spot(p)), reach(x, z))
  }

  private spot(p: Point): [number, number] {
    if (!p.who) return [p.at![0] + 0.5, p.at![1] + 0.5]
    const { x, z } = this.floor.actor(p.who)
    return [x, z]
  }

  /** 光點浮在哪裡。人的頭上要讓出一點，不然會埋在身體裡。 */
  private over(p: Point): Mark['over'] {
    if (p.on) return { x: p.on[0] + 0.5, z: p.on[1] + 0.5, y: p.on[2] }
    const [x, z] = this.spot(p)
    return { x, z, y: p.who ? HEAD : 0 }
  }

  update(dt: number, controls: Controls): boolean {
    const { floor, step } = this
    if (step.need.every((id) => this.used.has(id)) && (!step.until || inZone(step.until, floor.hero.x, floor.hero.z))) {
      floor.marks = []
      return true
    }
    if (controls.dir) this.wanted = null
    floor.drive(dt, controls)
    const near = this.pick(REACH, TALK)
    floor.marks = this.open.filter((p) => !p.quiet || p === near).map((p) => ({ at: this.cell(p), over: this.over(p), near: p === near, must: this.must(p) }))
    floor.prompt = near && { label: near.label }
    if (near && (controls.press || near === this.wanted)) this.use(near)
    else if (controls.press) {
      this.wanted = this.pick(NEARLY, NEARLY, true)
      if (this.wanted) floor.walkTo(this.cell(this.wanted))
    }
    return false
  }

  /** 目前任務非做不可、還沒做的。 */
  private must(p: Point): boolean {
    return this.step.need.includes(p.id) && !this.used.has(p.id)
  }

  /** 現在要做的那一個：目前任務非做不可的優先，其次才比遠近。only 是只找非做不可的。 */
  private pick(reach: number, talk: number, only = false): Point | null {
    return this.open
      .map((p) => ({ p, rank: this.must(p) ? 0 : 1, d: this.distance(p) }))
      .filter(({ p, rank, d }) => d <= (p.who ? talk : reach) && (!only || rank === 0))
      .sort((a, b) => a.rank - b.rank || a.d - b.d)[0]?.p ?? null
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

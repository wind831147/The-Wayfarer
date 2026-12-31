import { GameMap, MAPS, type Pt } from '../maps/index.ts'
import { Actor } from './actor.ts'
import { linesFor, meets } from './flags.ts'
import type { Flags, ActDef, Passage, Step, Zone } from './types.ts'

/** 這一格玩家做了什麼。 */
export interface Controls {
  dir: { x: number; z: number } | null
  /** 按著跑步鍵。 */
  run: boolean
}

/** 要由畫面那邊接手的事；做完呼叫 resume()。 */
export type Request =
  | { ask: 'say'; passage: Passage }
  /** 這一關結束。 */
  | { ask: 'next' }

/** 要持續好幾格的一件事。update 回傳 true 就是做完了。 */
export interface Activity {
  update(dt: number, controls: Controls): boolean
}

interface Frame { steps: Step[]; i: number; activity: Activity | null }

const HALT: Controls = { dir: null, run: false }
/** 走路時和別人至少隔這麼遠，不會穿過去。 */
const ELBOW = 0.75

export const inZone = ([[x, z], [w, d]]: Zone, px: number, pz: number): boolean => px >= x && px < x + w && pz >= z && pz < z + d

/**
 * 正在玩的一關：照順序做每一件事，記住人在哪、目標是什麼。
 * 只有規則，不碰畫面，所以整關可以在 Node 裡從頭跑到尾。
 */
export class ActRun {
  readonly def: ActDef
  readonly map: GameMap
  readonly flags: Flags
  readonly hero: Actor
  readonly cast = new Map<string, Actor>()
  /** 看得到的小物。 */
  readonly things: Set<string>
  goal = ''
  /** 等著畫面那邊接手的事。這時整關停住。 */
  request: Request | null = null
  /** 上一格玩家能不能自己走。 */
  free = false
  private readonly speed: { walk: number; run: number }
  private readonly frames: Frame[]

  /** before 是緊接著的上一關，主角與還在場上的人留在原地。 */
  constructor(def: ActDef, flags: Flags, speed: { walk: number; run: number }, before?: ActRun) {
    this.def = def
    this.flags = { ...flags }
    this.speed = speed
    this.map = before?.map ?? new GameMap(MAPS[def.map])
    this.hero = before?.hero ?? new Actor(this.map, def.hero)
    for (const stand of def.cast) this.cast.set(stand.who, before?.cast.get(stand.who) ?? new Actor(this.map, stand))
    this.things = new Set((def.things ?? []).filter((t) => !t.hidden).map((t) => t.id))
    this.frames = [{ steps: def.steps, i: 0, activity: null }]
    // 開頭的目標、站位馬上生效，亮起來就是對的樣子
    this.advance()
  }

  actor(who: string): Actor {
    return who === this.hero.who ? this.hero : this.cast.get(who)!
  }

  update(dt: number, controls: Controls = HALT): void {
    this.free = false
    if (this.request) return
    this.hero.walker.hold()
    for (const actor of this.cast.values()) actor.update(dt)
    const frame = this.frames.at(-1)!
    if (frame.activity) {
      if (!frame.activity.update(dt, controls)) return
      frame.activity = null
      frame.i++
    }
    this.advance()
  }

  /** 對白、畫面、戰鬥做完了，接著下一件事。 */
  resume(): void {
    this.request = null
    this.frames.at(-1)!.i++
    this.advance()
  }

  /** 全部停住，畫面不再內插。 */
  hold(): void {
    this.free = false
    for (const actor of [this.hero, ...this.cast.values()]) actor.walker.hold()
  }

  /** 玩家點了地上的一格。現在不能走、或走不到，回傳 false。 */
  goTo(at: Pt): boolean {
    return this.free && this.hero.walker.goTo(at)
  }

  /** 一直做到需要等的那一件。 */
  private advance(): void {
    while (!this.request) {
      const frame = this.frames.at(-1)!
      if (frame.i < frame.steps.length) {
        const depth = this.frames.length
        frame.activity = this.begin(frame.steps[frame.i])
        if (frame.activity || this.request) return
        // 分岔會多疊一層，回來時才輪到下一件
        if (this.frames.length === depth) frame.i++
      } else if (this.frames.length > 1) {
        this.frames.pop()
        this.frames.at(-1)!.i++
      } else this.request = { ask: 'next' }
    }
  }

  /** 開始做一件事；馬上做完的回傳 null。 */
  private begin(step: Step): Activity | null {
    switch (step.do) {
      case 'goal':
        this.goal = step.text
        return null
      case 'flag':
        Object.assign(this.flags, step.set)
        return null
      case 'say': {
        const lines = linesFor(step.passage.lines, this.flags)
        if (lines.length) this.request = { ask: 'say', passage: { id: step.passage.id, lines } }
        return null
      }
      case 'wait': {
        let left = step.seconds
        return { update: (dt) => (left -= dt) <= 1e-9 }
      }
      case 'thing':
        for (const id of step.show ?? []) this.things.add(id)
        for (const id of step.hide ?? []) this.things.delete(id)
        return null
      case 'move': {
        const actor = this.actor(step.who)
        let there = false
        actor.travel(step.stops, step.speed ?? this.speed.walk, () => {
          there = true
          if (step.face) actor.turn(step.face)
          if (step.leave) this.cast.delete(step.who)
        })
        const waiting: Activity = { update: (dt) => { if (actor === this.hero) actor.update(dt); return there } }
        return step.wait || actor === this.hero ? waiting : null
      }
      case 'put': {
        const actor = this.actor(step.who)
        actor.jump(step.at[0] + 0.5, step.at[1] + 0.5)
        if (step.face) actor.turn(step.face)
        if (step.lamp !== undefined) actor.lamp = step.lamp
        return null
      }
      case 'reach':
        return { update: (dt, controls) => { this.drive(dt, controls); return inZone(step.zone, this.hero.x, this.hero.z) } }
      case 'when': {
        const steps = meets(this.flags, step.is) ? step.then : step.else
        if (steps?.length) this.frames.push({ steps, i: 0, activity: null })
        return null
      }
    }
  }

  /** 讓玩家走一格。 */
  drive(dt: number, { dir, run }: Controls): void {
    const { walker } = this.hero
    this.free = true
    walker.update(dt, dir, run && this.def.run ? this.speed.run : this.speed.walk)
    if (this.bumped()) this.stepBack()
    this.hero.faceForward()
  }

  /** 這一格是不是往別人身上撞。離開時不擋，否則會黏住。 */
  private bumped(): boolean {
    const { x, z, prevX, prevZ } = this.hero.walker
    return [...this.cast.values()].some((a) => a.distanceTo(x, z) < ELBOW && a.distanceTo(x, z) < a.distanceTo(prevX, prevZ))
  }

  /** 退回這一格之前的位置，也不再往點過的地方走。 */
  private stepBack(): void {
    const { walker } = this.hero
    walker.stop()
    walker.x = walker.prevX
    walker.z = walker.prevZ
    walker.moving = false
  }
}

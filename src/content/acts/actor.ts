import { type GameMap, type Pt, Walker } from '../maps/index.ts'
import type { Face, Pose, Stand } from './types.ts'

/** 面向的角度，0 是面對鏡頭，逆時針為正。 */
export const ANGLE: Record<Face, number> = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 }

/** 場上的一個人：站在哪、朝哪、提不提燈。主角也是一個 Actor，只是由玩家操控。 */
export class Actor {
  readonly who: string
  readonly walker: Walker
  angle: number
  lamp: boolean
  look: string | undefined
  pose: Pose = 'stand'
  // 以下給畫面用：燈往後照、燈舉高、晃了幾下、正在揮手
  lampBack = false
  lampUp = false
  sway = 0
  waving = false
  private readonly stops: Pt[] = []
  /** 最後要到的地方。 */
  private goal: Pt | null = null
  private speed = 0
  private arrive: (() => void) | null = null

  constructor(map: GameMap, { who, at, face = 's', lamp = false, look }: Stand) {
    this.who = who
    this.walker = new Walker(map, at)
    this.angle = ANGLE[face]
    this.lamp = lamp
    this.look = look
  }

  get x(): number {
    return this.walker.x
  }

  get z(): number {
    return this.walker.z
  }

  /** 還有路要走。 */
  get travelling(): boolean {
    return this.stops.length > 0 || this.walker.following
  }

  distanceTo(x: number, z: number): number {
    return Math.hypot(this.x - x, this.z - z)
  }

  turn(face: Face): void {
    this.angle = ANGLE[face]
  }

  lookAt(x: number, z: number): void {
    if (this.distanceTo(x, z) > 0.05) this.angle = Math.atan2(x - this.x, z - this.z)
  }

  /** 依序走過每一站，走完做 arrive。 */
  travel(stops: Pt[], speed: number, arrive?: () => void): void {
    this.walker.stop()
    this.stops.splice(0, Infinity, ...stops)
    this.goal = stops.at(-1) ?? null
    this.speed = speed
    this.arrive = arrive ?? null
  }

  /** 不走路，直接在另一個地方。 */
  jump(x: number, z: number): void {
    this.stops.length = 0
    this.arrive = null
    this.walker.stop()
    this.walker.x = x
    this.walker.z = z
    this.walker.hold()
  }

  /** 沿著路線走一格。沒有路要走就站好。 */
  update(dt: number): void {
    const { walker } = this
    if (!this.travelling) {
      if (!this.arrive || !this.goal) { walker.hold(); return }
      // 還沒走到，路卻斷了：劇情在等他，重新找路；真的走不到就直接過去，不能讓整關停住
      this.stops.push(this.goal)
    }
    if (!walker.following) {
      const next = this.stops.shift()!
      if (!walker.goTo(next)) {
        if (this.stops.length) return
        const { arrive } = this
        this.jump(next[0] + 0.5, next[1] + 0.5)
        arrive?.()
        return
      }
    }
    walker.update(dt, null, this.speed)
    this.faceForward()
    if (!this.travelling && this.arrive) {
      const done = this.arrive
      this.arrive = null
      done()
    }
  }

  /** 朝向跟著剛才移動的方向。 */
  faceForward(): void {
    const { x, z, prevX, prevZ, moving } = this.walker
    if (moving) this.angle = Math.atan2(x - prevX, z - prevZ)
  }
}

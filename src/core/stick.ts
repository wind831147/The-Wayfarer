import type { Point } from './viewport.ts'

/** 搖桿的手感。radius 是推到底有多遠，單位是點；其餘是推了幾成。 */
export const STICK = {
  radius: 54,
  /** 沒推超過這裡不算動：手指放著不會自己走，躲著的時候手抖也沒關係。 */
  dead: 0.22,
  /** 推到這裡開始跑，退到 walk 以下才變回走，不會在邊界一直換。 */
  run: 0.92, walk: 0.76,
  /** 拖得比這更遠，圓心跟著走，往回推馬上就轉向。 */
  leash: 1.3,
  /** 離正上下左右這麼近（弧度）就當作正的：走得直，也才會自己讓開擋路的小東西。 */
  square: 0.24,
} as const

/** 手機的搖桿：按在哪裡就出現在哪裡。只有規則，畫出來是 ui 的事。 */
export class Stick {
  /** 圓心，與手指在圓裡的位置；沒按著是 null。 */
  base: Point | null = null
  knob: Point = { x: 0, y: 0 }
  /** 推到底了。 */
  running = false
  private finger: number | null = null
  /** 還在推的時候又按下的另一隻手指。 */
  private spare: { finger: number; at: Point } | null = null

  /** 已經有一隻手指在推，後來的先等著；前一隻放開就換它，換手時才不會推了不動。 */
  press(finger: number, at: Point): void {
    if (this.finger !== null) { this.spare = { finger, at: { ...at } }; return }
    this.finger = finger
    this.base = { ...at }
    this.knob = { x: 0, y: 0 }
    this.running = false
  }

  move(finger: number, { x, y }: Point): void {
    const { base, spare } = this
    if (finger === spare?.finger) spare.at = { x, y }
    if (finger !== this.finger || !base) return
    let [dx, dy] = [x - base.x, y - base.y]
    const far = Math.hypot(dx, dy)
    const over = far - STICK.radius * STICK.leash
    if (over > 0) {
      base.x += (dx / far) * over
      base.y += (dy / far) * over
      ;[dx, dy] = [x - base.x, y - base.y]
    }
    const pushed = Math.hypot(dx, dy) / STICK.radius
    this.running = pushed >= (this.running ? STICK.walk : STICK.run)
    const inside = Math.max(1, pushed)
    this.knob = { x: dx / inside, y: dy / inside }
  }

  /** 放開就停，不留任何速度。不給 finger 是全部作廢：切走、轉動手機、被來電打斷。 */
  release(finger?: number): void {
    const { spare } = this
    if (finger === undefined || finger === spare?.finger) this.spare = null
    if (finger !== undefined && finger !== this.finger) return
    this.finger = this.base = this.spare = null
    this.knob = { x: 0, y: 0 }
    this.running = false
    if (finger !== undefined && spare) this.press(spare.finger, spare.at)
  }

  /** 往哪裡走，長度是 1；沒推夠遠是 null。 */
  get dir(): { x: number; z: number } | null {
    const { x, y } = this.knob
    if (!this.base || Math.hypot(x, y) < STICK.dead * STICK.radius) return null
    const angle = Math.atan2(y, x)
    const straight = Math.round(angle / (Math.PI / 2)) * (Math.PI / 2)
    const to = Math.abs(angle - straight) < STICK.square ? straight : angle
    // 正的方向要剛好是 0，讓路的規則看的是「只往一個方向」
    const clean = (v: number) => (Math.abs(v) < 1e-9 ? 0 : v)
    return { x: clean(Math.cos(to)), z: clean(Math.sin(to)) }
  }
}

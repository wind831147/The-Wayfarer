import type { GameMap } from './game-map.ts'
import { findPath } from './pathfinding.ts'
import type { Dir, Pt } from './types.ts'

const RADIUS = 0.28
/** 離石階口這麼幾格以內，往石階按就會自己靠過去。 */
const STAIRS_NEAR = 2

/** 角色移動與碰撞（不含任何渲染）。座標為連續值，格心在 .5。 */
export class Walker {
  map: GameMap
  x: number
  z: number
  prevX: number
  prevZ: number
  moving = false
  private route: Pt[] = []

  constructor(map: GameMap, at: Pt) {
    this.map = map
    this.x = this.prevX = at[0] + 0.5
    this.z = this.prevZ = at[1] + 0.5
  }

  get cell(): Pt {
    return [Math.floor(this.x), Math.floor(this.z)]
  }

  get following(): boolean {
    return this.route.length > 0
  }

  stop(): void {
    this.route = []
  }

  /** 原地停住但保留路線，對話結束後可接著走。 */
  hold(): void {
    this.prevX = this.x
    this.prevZ = this.z
    this.moving = false
  }

  goTo(target: Pt): boolean {
    const path = findPath(this.map, this.cell, target)
    // 先回到目前格心，之後每一段都走在格心連線上，不會卡牆角
    this.route = path ? (this.towards(path[0]) ? path : [this.cell, ...path]) : []
    return path !== null
  }

  /** 已經在往下一格的格心連線上，不必退回格心；否則走到一半再點一次會往回抖。 */
  private towards(next: Pt | undefined): boolean {
    if (!next) return false
    const [cx, cz] = this.cell
    const [dx, dz] = [this.x - cx - 0.5, this.z - cz - 0.5]
    const [sx, sz] = [next[0] - cx, next[1] - cz]
    return Math.abs(dx * sz - dz * sx) < 1e-6 && dx * sx + dz * sz >= 0
  }

  /** dir 有值時由玩家操控，並取消自動路徑。 */
  update(dt: number, dir: { x: number; z: number } | null, speed: number): void {
    this.prevX = this.x
    this.prevZ = this.z
    if (dir) {
      this.stop()
      const dx = dir.x * speed * dt
      const dz = dir.z * speed * dt
      this.sidestep(dir, speed * dt)
      if (this.fits(this.x + dx, this.z)) this.x += dx
      if (this.fits(this.x, this.z + dz)) this.z += dz
    } else {
      let budget = speed * dt
      while (budget > 0 && this.route.length) {
        const tx = this.route[0][0] + 0.5
        const tz = this.route[0][1] + 0.5
        const dist = Math.hypot(tx - this.x, tz - this.z)
        if (dist <= budget) {
          this.x = tx
          this.z = tz
          budget -= dist
          this.route.shift()
        } else {
          this.x += ((tx - this.x) / dist) * budget
          this.z += ((tz - this.z) / dist) * budget
          budget = 0
        }
      }
    }
    this.moving = Math.hypot(this.x - this.prevX, this.z - this.prevZ) > 1e-5
  }

  /** 只按一個方向卻被一格寬的東西（水缸、柱子、牆角）擋住時，自己往旁邊讓，不用玩家再對準一次。 */
  private sidestep({ x, z }: { x: number; z: number }, step: number): void {
    if ((x && z) || this.fits(this.x + x * step, this.z + z * step)) return
    const [cx, cz] = this.cell
    const ahead: Dir = x > 0 ? 'e' : x < 0 ? 'w' : z > 0 ? 's' : 'n'
    const [plus, minus]: Dir[] = z ? ['e', 'w'] : ['s', 'n']
    const across = z ? this.x - cx : this.z - cz
    // 前面是通的，只是身體勾到牆角：往格子中央靠
    let way = this.map.canStep(cx, cz, ahead) ? (across < 0.5 ? 1 : -1) : 0
    if (!way) {
      // 前面有東西：旁邊那一格過得去才讓，兩邊都行就選近的；要讓太遠就停住
      const open = ([1, -1] as const).filter((side) => {
        const [sx, sz] = z ? [side, 0] : [0, side]
        return (side > 0 ? 1 + RADIUS - across : across + RADIUS) < 0.8 && this.map.canStep(cx, cz, side > 0 ? plus : minus) && this.map.canStep(cx + sx, cz + sz, ahead)
      })
      way = open.length > 1 ? (across >= 0.5 ? 1 : -1) : open[0] ?? 0
    }
    if (!way) way = this.towardStairs(ahead, z ? 'x' : 'z', plus, minus)
    if (!way) return
    const [nx, nz] = z ? [this.x + way * step, this.z] : [this.x, this.z + way * step]
    if (this.fits(nx, nz)) [this.x, this.z] = [nx, nz]
  }

  /** 站在石階口旁邊往石階的方向按：自己靠過去，不會按了沒反應。回傳往哪一邊。 */
  private towardStairs(ahead: Dir, axis: 'x' | 'z', plus: Dir, minus: Dir): number {
    const { map } = this
    const [cx, cz] = this.cell
    const [dx, dz] = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[ahead]
    for (let far = 1; far <= STAIRS_NEAR; far++) {
      for (const side of [1, -1]) {
        const at = (k: number): Pt => (axis === 'x' ? [cx + side * k, cz] : [cx, cz + side * k])
        const [x, z] = at(far)
        if (!map.inside(x + dx, z + dz) || map.terrain[map.idx(x + dx, z + dz)] !== 'stairs' || !map.canStep(x, z, ahead)) continue
        if (Array.from({ length: far }, (_, k) => at(k)).every(([px, pz]) => map.canStep(px, pz, side > 0 ? plus : minus))) return side
      }
    }
    return 0
  }

  /** 以中心格為準，碰撞框碰到的每一格都必須能從中心格走過去。 */
  fits(x: number, z: number): boolean {
    const cx = Math.floor(x)
    const cz = Math.floor(z)
    if (!this.map.walkable(cx, cz)) return false
    const h: Dir | null = Math.floor(x + RADIUS) > cx ? 'e' : Math.floor(x - RADIUS) < cx ? 'w' : null
    const v: Dir | null = Math.floor(z + RADIUS) > cz ? 's' : Math.floor(z - RADIUS) < cz ? 'n' : null
    if (h && !this.map.canStep(cx, cz, h)) return false
    if (v && !this.map.canStep(cx, cz, v)) return false
    if (h && v) return this.map.canStep(cx + (h === 'e' ? 1 : -1), cz, v)
    return true
  }
}

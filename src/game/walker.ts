import { findPath } from '../world/pathfinding.ts'
import type { GameMap } from '../world/game-map.ts'
import type { Dir, Pt } from '../world/types.ts'

const RADIUS = 0.28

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
    this.route = path ? [this.cell, ...path] : []
    return path !== null
  }

  /** dir 有值時由玩家操控，並取消自動路徑。 */
  update(dt: number, dir: { x: number; z: number } | null, speed: number): void {
    this.prevX = this.x
    this.prevZ = this.z
    if (dir) {
      this.stop()
      const dx = dir.x * speed * dt
      const dz = dir.z * speed * dt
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

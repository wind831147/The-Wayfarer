import type { Pt, Waypoint } from '../world/types.ts'
import type { GameMap } from '../world/game-map.ts'

/** 追蹤一張地圖的景點進度。 */
export class Tour {
  readonly map: GameMap
  readonly visited = new Set<number>()

  constructor(map: GameMap) {
    this.map = map
  }

  get total(): number {
    return this.map.recipe.waypoints.length
  }

  /** 下一個該去的地方：未造訪的景點，全數完成後是出口。 */
  get target(): Pt {
    return this.map.recipe.waypoints.find((_, i) => !this.visited.has(i))?.at ?? this.map.recipe.exit
  }

  /** 走進景點 1.5 格內算造訪；回傳這次新抵達的景點。 */
  visit(x: number, z: number): Waypoint | null {
    for (const [i, w] of this.map.recipe.waypoints.entries()) {
      if (this.visited.has(i) || Math.hypot(w.at[0] + 0.5 - x, w.at[1] + 0.5 - z) > 1.5) continue
      this.visited.add(i)
      return w
    }
    return null
  }

  /** 是否站在已造訪的景點旁；景點造訪後就是休息處。 */
  atRest(x: number, z: number): boolean {
    return this.map.recipe.waypoints.some((w, i) => this.visited.has(i) && Math.hypot(w.at[0] + 0.5 - x, w.at[1] + 0.5 - z) <= 1.5)
  }

  atExit(x: number, z: number): boolean {
    const [ex, ez] = this.map.recipe.exit
    return Math.hypot(ex + 0.5 - x, ez + 0.5 - z) < 0.7
  }
}

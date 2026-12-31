import { createRng, noise2 } from '../../core/index.ts'
import { PROP_DEFS } from './props.ts'
import type { Build, Dir, MapOp, MapRecipe, PlacedProp, PropKind, Pt, TerrainId } from './types.ts'

export const DIRS: Record<Dir, Pt> = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }
const OPPOSITE: Record<Dir, Dir> = { n: 's', s: 'n', e: 'w', w: 'e' }

/** 戰鬥鏡頭較低，舞台南側要淨空更遠。 */
const ARENA_VIEW = 9
const TALL: PropKind[] = ['tree', 'pine', 'palm']

/** 鏡頭由南往北俯視：南方 1～5 格、左右 2 格內的高大植物會遮住 at。 */
export function blocksView(kind: PropKind, x: number, z: number, at: Pt, depth = 5): boolean {
  return TALL.includes(kind) && Math.abs(x - at[0]) <= 2 && z > at[1] && z - at[1] <= depth
}

/** 地圖的純資料與規則（不依賴 Three.js，可直接在 Node 測試）。 */
export class GameMap {
  readonly recipe: MapRecipe
  readonly w: number
  readonly d: number
  readonly terrain: TerrainId[]
  readonly height: number[]
  readonly stairsUp: (Dir | null)[]
  readonly solid: boolean[]
  readonly props: PlacedProp[] = []
  /** 建置時發現的配方錯誤，測試會要求必須為空。 */
  readonly issues: string[] = []

  /** 必須看得清楚的位置（景點與 NPC），散佈植物時會讓出視線。 */
  private readonly focal: Pt[]

  constructor(recipe: MapRecipe, focal: Pt[] = []) {
    this.recipe = recipe
    this.focal = [...focal, ...recipe.waypoints.map((w) => w.at)]
    ;[this.w, this.d] = recipe.size
    const n = this.w * this.d
    this.terrain = new Array<TerrainId>(n).fill(recipe.base)
    this.height = new Array<number>(n).fill(0)
    this.stairsUp = new Array<Dir | null>(n).fill(null)
    this.solid = new Array<boolean>(n).fill(false)
    const rng = createRng(recipe.seed)
    for (const op of recipe.ops) this.apply(op, rng)
    for (const b of recipe.builds ?? []) this.build(b)
  }

  arenaCells(): Pt[] {
    const { arena } = this.recipe
    if (!arena) return []
    const cells: Pt[] = []
    for (let dz = -1; dz <= 1; dz++) for (let dx = -4; dx <= 4; dx++) cells.push([arena[0] + dx, arena[1] + dz])
    return cells
  }

  inside(x: number, z: number): boolean {
    return x >= 0 && z >= 0 && x < this.w && z < this.d
  }

  idx(x: number, z: number): number {
    return z * this.w + x
  }

  walkable(x: number, z: number): boolean {
    if (!this.inside(x, z)) return false
    const i = this.idx(x, z)
    return !this.solid[i] && this.terrain[i] !== 'water'
  }

  /** 讓角色等動態物件佔住一格。 */
  occupy(at: Pt, label: string): void {
    const { spawn, exit, waypoints } = this.recipe
    if (!this.walkable(...at)) this.issues.push(`${label} @ (${at}) 位置無法站立`)
    else if (this.stairsUp[this.idx(...at)]) this.issues.push(`${label} @ (${at}) 不能站在樓梯上`)
    if ([spawn, exit, ...waypoints.map((w) => w.at)].some((p) => p[0] === at[0] && p[1] === at[1])) this.issues.push(`${label} @ (${at}) 擋住起點、出口或景點`)
    if (this.inside(...at)) this.solid[this.idx(...at)] = true
  }

  /** 相鄰格 a → 方向 dir 是否能走過去；高度不同時只能經由樓梯。 */
  canStep(x: number, z: number, dir: Dir): boolean {
    const [dx, dz] = DIRS[dir]
    if (!this.walkable(x, z) || !this.walkable(x + dx, z + dz)) return false
    const a = this.idx(x, z)
    const b = this.idx(x + dx, z + dz)
    const ua = this.stairsUp[a]
    if (ua && ua === this.stairsUp[b] && this.height[a] === this.height[b] && dir !== ua && dir !== OPPOSITE[ua]) return true
    const ea = this.edge(a, dir)
    return ea !== null && ea === this.edge(b, OPPOSITE[dir])
  }

  private edge(i: number, side: Dir): number | null {
    const up = this.stairsUp[i]
    if (!up) return this.height[i]
    if (side === up) return this.height[i] + 0.5
    if (side === OPPOSITE[up]) return this.height[i] - 0.5
    return null
  }

  /** 站立高度；x、z 為連續座標，整數部分是格子、格心在 .5。 */
  heightAt(x: number, z: number): number {
    const cx = Math.min(this.w - 1, Math.max(0, Math.floor(x)))
    const cz = Math.min(this.d - 1, Math.max(0, Math.floor(z)))
    const i = this.idx(cx, cz)
    const up = this.stairsUp[i]
    if (!up) return this.height[i]
    const [dx, dz] = DIRS[up]
    return this.height[i] + (x - cx - 0.5) * dx + (z - cz - 0.5) * dz
  }

  private apply(op: MapOp, rng: () => number): void {
    switch (op.op) {
      case 'rect':
        this.eachRect(op.at, op.size, (i) => this.paint(i, op.t, op.h))
        break
      case 'blob': {
        const seed = Math.floor(rng() * 1e6)
        this.eachCell((x, z, i) => {
          const dx = x - op.at[0]
          const dz = z - op.at[1]
          const a = Math.atan2(dz, dx)
          const wobble = 0.82 + 0.36 * noise2(Math.cos(a) * 1.7 + 9, Math.sin(a) * 1.7 + 9, seed)
          if (Math.hypot(dx, dz) <= op.r * wobble) this.paint(i, op.t, op.h)
        })
        break
      }
      case 'river':
        this.eachAlong(op.points, op.width, (i) => this.paint(i, 'water'))
        break
      case 'path':
        this.eachAlong(op.points, op.width, (i) => {
          if (this.terrain[i] === 'stairs') return
          this.paint(i, this.terrain[i] === 'water' || this.terrain[i] === 'bridge' ? 'bridge' : (op.t ?? 'path'))
        })
        break
      case 'stairs':
        this.eachRect(op.at, op.size, (i) => {
          this.paint(i, 'stairs', op.h)
          this.stairsUp[i] = op.up ?? 'n'
        })
        break
      case 'prop':
        this.place(op.kind, op.at, op.scale ?? 1)
        break
      case 'scatter':
        this.scatter(op, rng)
        break
    }
  }

  private paint(i: number, t?: TerrainId, h?: number): void {
    if (t) {
      this.terrain[i] = t
      this.stairsUp[i] = null
    }
    if (h !== undefined) this.height[i] = h
  }

  private place(kind: PropKind, at: Pt, scale: number): void {
    const cells = PROP_DEFS[kind].solid.length ? PROP_DEFS[kind].solid : [[0, 0] as Pt]
    let base: number | null = null
    for (const [dx, dz] of cells) {
      const x = at[0] + dx
      const z = at[1] + dz
      const label = `${kind} @ (${x},${z})`
      if (!this.inside(x, z)) { this.issues.push(`${label} 超出地圖`); continue }
      const i = this.idx(x, z)
      if (this.solid[i]) this.issues.push(`${label} 與其他物件重疊`)
      if (this.terrain[i] === 'water' || this.terrain[i] === 'stairs') this.issues.push(`${label} 不能放在 ${this.terrain[i]}`)
      base ??= this.height[i]
      if (this.height[i] !== base) this.issues.push(`${label} 地基高度不一致`)
      if (PROP_DEFS[kind].solid.length) this.solid[i] = true
    }
    this.props.push({ kind, x: at[0], z: at[1], scale })
  }

  private build({ kind, name, at, size, open = 0 }: Build): void {
    if (kind === 'eaves') return
    const label = `${name ?? kind} @ (${at})`
    const base = this.inside(...at) ? this.height[this.idx(...at)] : 0
    const side = (size[0] - open) / 2
    for (let z = at[1]; z < at[1] + size[1]; z++) for (let x = at[0]; x < at[0] + size[0]; x++) {
      if (!this.inside(x, z)) { this.issues.push(`${label} 超出地圖`); return }
      const i = this.idx(x, z)
      if (this.height[i] !== base) { this.issues.push(`${label} 地基高低不同 (${x},${z})`); return }
      if (open && x >= at[0] + side && x < at[0] + size[0] - side) continue
      if (this.solid[i]) this.issues.push(`${label} 與其他物件重疊 (${x},${z})`)
      if (this.terrain[i] === 'stairs') this.issues.push(`${label} 不能放在石階上`)
      // 矮草叢看起來就踩得過去
      if (kind !== 'scrub') this.solid[i] = true
    }
  }

  private scatter(op: Extract<MapOp, { op: 'scatter' }>, rng: () => number): void {
    const on = op.on ?? ['grass']
    const { spawn, exit, waypoints } = this.recipe
    const reserved = [spawn, exit, ...waypoints.map((w) => w.at)]
    const taken = new Set(this.props.map((p) => this.idx(p.x, p.z)))
    this.eachRect(op.area?.at ?? [0, 0], op.area?.size ?? [this.w, this.d], (i, x, z) => {
      const roll = rng()
      const pick = rng()
      const size = rng()
      if (roll > op.density || !on.includes(this.terrain[i]) || this.solid[i] || taken.has(i)) return
      if (reserved.some(([rx, rz]) => Math.abs(rx - x) <= 1 && Math.abs(rz - z) <= 1)) return
      const kind = op.kinds[Math.floor(pick * op.kinds.length)]
      if (this.focal.some(([fx, fz]) => fx === x && fz === z)) return
      if (this.arenaCells().some((at) => (at[0] === x && at[1] === z && PROP_DEFS[kind].solid.length) || blocksView(kind, x, z, at, ARENA_VIEW))) return
      if (this.focal.some((at) => blocksView(kind, x, z, at))) return
      const isSolid = PROP_DEFS[kind].solid.length > 0
      // 緊貼樓梯放障礙物會堵住出入口
      if (isSolid && Object.values(DIRS).some(([dx, dz]) => this.inside(x + dx, z + dz) && this.terrain[this.idx(x + dx, z + dz)] === 'stairs')) return
      if (isSolid) this.solid[i] = true
      taken.add(i)
      this.props.push({ kind, x, z, scale: 0.85 + size * 0.35 })
    })
  }

  private eachCell(fn: (x: number, z: number, i: number) => void): void {
    for (let z = 0; z < this.d; z++) for (let x = 0; x < this.w; x++) fn(x, z, this.idx(x, z))
  }

  private eachRect(at: Pt, size: Pt, fn: (i: number, x: number, z: number) => void): void {
    for (let z = at[1]; z < at[1] + size[1]; z++) {
      for (let x = at[0]; x < at[0] + size[0]; x++) if (this.inside(x, z)) fn(this.idx(x, z), x, z)
    }
  }

  private eachAlong(points: Pt[], width: number, fn: (i: number) => void): void {
    const r = width / 2
    this.eachCell((x, z, i) => {
      for (let k = 0; k + 1 < points.length; k++) {
        const [ax, az] = points[k]
        const [bx, bz] = points[k + 1]
        const len2 = (bx - ax) ** 2 + (bz - az) ** 2
        const t = len2 ? Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / len2)) : 0
        if (Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az)) <= r) { fn(i); return }
      }
    })
  }
}

import type { GameMap } from './game-map.ts'
import type { Dir, Pt } from './types.ts'

const STEPS: { d: Pt; dirs: Dir[] }[] = [
  { d: [0, -1], dirs: ['n'] }, { d: [0, 1], dirs: ['s'] }, { d: [1, 0], dirs: ['e'] }, { d: [-1, 0], dirs: ['w'] },
  { d: [1, -1], dirs: ['n', 'e'] }, { d: [-1, -1], dirs: ['n', 'w'] },
  { d: [1, 1], dirs: ['s', 'e'] }, { d: [-1, 1], dirs: ['s', 'w'] },
]

/** 斜走必須兩條直角路線都通，避免穿過牆角。 */
export function canMove(map: GameMap, x: number, z: number, dirs: Dir[], d: Pt): boolean {
  if (dirs.length === 1) return map.canStep(x, z, dirs[0])
  const [v, h] = dirs
  return map.canStep(x, z, v) && map.canStep(x, z, h) && map.canStep(x + d[0], z, v) && map.canStep(x, z + d[1], h)
}

/** Dijkstra／A*；回傳不含起點的格子路徑，走不到時回傳 null。 */
export function findPath(map: GameMap, from: Pt, to: Pt): Pt[] | null {
  if (!map.walkable(...from) || !map.walkable(...to)) return null
  const start = map.idx(...from)
  const goal = map.idx(...to)
  const cost = new Map<number, number>([[start, 0]])
  const prev = new Map<number, number>()
  const open = new Set<number>([start])
  const heuristic = (i: number) => Math.hypot((i % map.w) - to[0], Math.floor(i / map.w) - to[1])
  while (open.size) {
    let cur = -1
    let best = Infinity
    for (const i of open) {
      const f = cost.get(i)! + heuristic(i)
      if (f < best) { best = f; cur = i }
    }
    if (cur === goal) {
      const path: Pt[] = []
      for (let i = goal; i !== start; i = prev.get(i)!) path.push([i % map.w, Math.floor(i / map.w)])
      return path.reverse()
    }
    open.delete(cur)
    const x = cur % map.w
    const z = Math.floor(cur / map.w)
    for (const { d, dirs } of STEPS) {
      if (!canMove(map, x, z, dirs, d)) continue
      const next = map.idx(x + d[0], z + d[1])
      const c = cost.get(cur)! + Math.hypot(d[0], d[1])
      if (c < (cost.get(next) ?? Infinity) - 1e-9) {
        cost.set(next, c)
        prev.set(next, cur)
        open.add(next)
      }
    }
  }
  return null
}

/** 從起點可抵達的所有格子。 */
export function reachable(map: GameMap, from: Pt): Set<number> {
  const seen = new Set<number>([map.idx(...from)])
  const stack: Pt[] = [from]
  while (stack.length) {
    const [x, z] = stack.pop()!
    for (const { d, dirs } of STEPS.slice(0, 4)) {
      const i = map.idx(x + d[0], z + d[1])
      if (!map.canStep(x, z, dirs[0]) || seen.has(i)) continue
      seen.add(i)
      stack.push([x + d[0], z + d[1]])
    }
  }
  return seen
}

import type { GameMap, Pt } from '../maps/index.ts'

const STEP = 0.25
/** 換算時，高低差一格當成平面上幾格。路是之字形，直線看很近，其實可能隔著一層石階。 */
const CLIMB = 4

/** 一條固定的路線。位置用「從頭走了幾格」表示，兩個人的遠近才能沿路算。 */
export class Track {
  readonly length: number
  private readonly map: GameMap
  private readonly dots: { x: number; z: number; y: number; s: number }[] = []

  constructor(map: GameMap, points: Pt[]) {
    this.map = map
    let s = 0
    points.forEach(([px, pz], i) => {
      const [x, z] = [px + 0.5, pz + 0.5]
      if (i === 0) { this.dots.push({ x, z, y: map.heightAt(x, z), s }); return }
      const from = this.dots.at(-1)!
      const len = Math.hypot(x - from.x, z - from.z)
      const n = Math.max(1, Math.round(len / STEP))
      for (let k = 1; k <= n; k++) {
        const at = { x: from.x + ((x - from.x) * k) / n, z: from.z + ((z - from.z) * k) / n }
        this.dots.push({ ...at, y: map.heightAt(at.x, at.z), s: s + (len * k) / n })
      }
      s += len
    })
    this.length = s
  }

  /** 走了 s 格時在哪裡。 */
  at(s: number): { x: number; z: number } {
    const i = Math.max(1, this.dots.findIndex((d) => d.s >= s))
    if (s >= this.length) return this.dots.at(-1)!
    const [a, b] = [this.dots[i - 1], this.dots[i]]
    const k = Math.min(1, Math.max(0, (s - a.s) / (b.s - a.s)))
    return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k }
  }

  /** 離這個位置最近的路上那一點，走了幾格。 */
  near(x: number, z: number): number {
    const y = this.map.heightAt(x, z)
    let best = Infinity
    let found = 0
    for (const d of this.dots) {
      const far = Math.hypot(d.x - x, d.z - z, (d.y - y) * CLIMB)
      if (far < best) { best = far; found = d.s }
    }
    return found
  }

  /** s 之前最後一段石階，從走了幾格到走了幾格；沒有石階回傳 null。 */
  stairsBefore(s: number): { from: number; to: number } | null {
    const { map } = this
    const on = this.dots.filter((d) => d.s <= s && map.stairsUp[map.idx(Math.floor(d.x), Math.floor(d.z))])
    if (!on.length) return null
    let i = on.length - 1
    while (i > 0 && on[i].s - on[i - 1].s < STEP * 2) i--
    return { from: on[i].s, to: on.at(-1)!.s + STEP }
  }
}

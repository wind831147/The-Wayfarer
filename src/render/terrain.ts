import * as THREE from 'three'
import type { GameMap, TerrainId } from '../content/maps/index.ts'
import { noise2 } from '../core/index.ts'
import { type GroundKey, TILE_SPAN } from './textures.ts'

/** 地圖外圍延伸的裝飾格數，避免看到世界邊緣。 */
export const SKIRT = 16
const WATER_Y = -0.28
const BED_Y = -0.9
const FRINGE = 0.42

type V3 = [number, number, number]

class Quads {
  pos: number[] = []
  nor: number[] = []
  uv: number[] = []
  col: number[] = []
  idx: number[] = []

  /** 頂點以逆時針排列。 */
  add(p: [V3, V3, V3, V3], n: V3, uv: [number, number][], shade: number[]): void {
    const o = this.pos.length / 3
    p.forEach((v, i) => {
      this.pos.push(...v)
      this.nor.push(...n)
      this.uv.push(...uv[i])
      this.col.push(shade[i], shade[i], shade[i])
    })
    // 對角線依明暗選擇，避免轉角陰影出現鋸齒摺痕
    if (shade[0] + shade[2] >= shade[1] + shade[3]) this.idx.push(o, o + 1, o + 2, o, o + 2, o + 3)
    else this.idx.push(o + 1, o + 2, o + 3, o + 1, o + 3, o)
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setIndex(this.idx)
    return g
  }
}

const TOP_KEY: Record<TerrainId, GroundKey> = {
  grass: 'grass', path: 'path', soil: 'soil', sand: 'sand', stone: 'stone', ice: 'ice', water: 'water', bridge: 'wood', stairs: 'stone',
}

const SIDES: { d: [number, number]; a: [number, number]; b: [number, number] }[] = [
  // a → b 為從外側看時由左到右
  { d: [0, 1], a: [0, 1], b: [1, 1] },
  { d: [0, -1], a: [1, 0], b: [0, 0] },
  { d: [1, 0], a: [1, 1], b: [1, 0] },
  { d: [-1, 0], a: [0, 0], b: [0, 1] },
]

export function buildTerrain(map: GameMap, materials: Record<GroundKey, THREE.Material>): THREE.Group {
  const layers = new Map<GroundKey, Quads>()
  const layer = (k: GroundKey) => {
    let q = layers.get(k)
    if (!q) layers.set(k, (q = new Quads()))
    return q
  }
  const cell = (x: number, z: number) => map.idx(Math.min(map.w - 1, Math.max(0, x)), Math.min(map.d - 1, Math.max(0, z)))
  const terrain = (x: number, z: number) => map.terrain[cell(x, z)]
  const height = (x: number, z: number) => map.height[cell(x, z)]
  /** 該格實體地面高度（水與橋下方是河床）。 */
  const solidY = (x: number, z: number) => {
    const t = terrain(x, z)
    const h = height(x, z)
    return t === 'water' || t === 'bridge' ? h + BED_Y : t === 'stairs' ? h - 0.5 : h
  }
  const flat = (x0: number, z0: number, x1: number, z1: number, y: number): [V3, V3, V3, V3] => [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]]
  const flatUv = (x0: number, z0: number, x1: number, z1: number): [number, number][] =>
    [[x0, -z1], [x1, -z1], [x1, -z0], [x0, -z0]].map(([u, v]) => [u / TILE_SPAN, v / TILE_SPAN])

  for (let z = -SKIRT; z < map.d + SKIRT; z++) {
    for (let x = -SKIRT; x < map.w + SKIRT; x++) {
      const t = terrain(x, z)
      const h = height(x, z)
      const tone = (vx: number, vz: number) => 0.86 + 0.26 * noise2(vx / 5, vz / 5, map.recipe.seed)
      const ao = (cx: number, cz: number, y: number) => {
        let higher = 0
        for (const [ox, oz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) if (solidY(cx + ox, cz + oz) > y + 0.3) higher++
        return (1 - higher * 0.17) * tone(cx, cz)
      }
      const corners = (y: number) => [ao(x, z + 1, y), ao(x + 1, z + 1, y), ao(x + 1, z, y), ao(x, z, y)]
      const rect = [x, z, x + 1, z + 1] as const

      if (t === 'stairs') {
        const up = map.stairsUp[cell(x, z)] ?? 'n'
        const N = 4
        for (let s = 0; s < N; s++) {
          const y = h - 0.5 + (s + 1) / N
          const a = s / N
          const b = (s + 1) / N
          const r = up === 'n' ? [x, z + 1 - b, x + 1, z + 1 - a] : up === 's' ? [x, z + a, x + 1, z + b] : up === 'e' ? [x + a, z, x + b, z + 1] : [x + 1 - b, z, x + 1 - a, z + 1]
          const [x0, z0, x1, z1] = r
          layer('stone').add(flat(x0, z0, x1, z1, y), [0, 1, 0], flatUv(x0, z0, x1, z1), [1.05, 1.05, 1.05, 1.05])
          for (const { d, a: pa, b: pb } of SIDES) {
            const ax = pa[0] ? x1 : x0
            const az = pa[1] ? z1 : z0
            const bx = pb[0] ? x1 : x0
            const bz = pb[1] ? z1 : z0
            const u0 = d[0] ? -az * d[0] : ax * d[1]
            const u1 = d[0] ? -bz * d[0] : bx * d[1]
            // 旁邊的地比這一階的底還低時，側面要一路補到地上，不然會看穿
            const y0 = Math.min(h - 0.5, solidY(x + d[0], z + d[1]))
            layer('stone').add([[ax, y0, az], [bx, y0, bz], [bx, y, bz], [ax, y, az]], [d[0], 0, d[1]],
              [[u0 / 4, y0 / 4], [u1 / 4, y0 / 4], [u1 / 4, y / 4], [u0 / 4, y / 4]], [0.7, 0.7, 0.8, 0.8])
          }
        }
        continue
      }

      if (t === 'water' || t === 'bridge') {
        layer('sand').add(flat(...rect, h + BED_Y), [0, 1, 0], flatUv(...rect), [0.5, 0.5, 0.5, 0.5])
        layer('water').add(flat(...rect, h + WATER_Y), [0, 1, 0], flatUv(...rect), [1, 1, 1, 1])
        if (t === 'bridge') {
          layer('wood').add(flat(...rect, h + 0.02), [0, 1, 0], flatUv(...rect), corners(h))
        }
      } else {
        layer(TOP_KEY[t]).add(flat(...rect, h), [0, 1, 0], flatUv(...rect), corners(h))
      }

      const self = solidY(x, z)
      for (const { d, a, b } of SIDES) {
        const nx = x + d[0]
        const nz = z + d[1]
        const nt = terrain(nx, nz)
        const other = solidY(nx, nz)
        const ax = x + a[0]
        const az = z + a[1]
        const bx = x + b[0]
        const bz = z + b[1]
        const u0 = (d[0] ? -az * d[0] : ax * d[1]) / TILE_SPAN
        const u1 = (d[0] ? -bz * d[0] : bx * d[1]) / TILE_SPAN
        const wall = (key: GroundKey, y0: number, y1: number, lo: number, hi: number, out = 0) => {
          const ox = d[0] * out
          const oz = d[1] * out
          layer(key).add([[ax + ox, y0, az + oz], [bx + ox, y0, bz + oz], [bx + ox, y1, bz + oz], [ax + ox, y1, az + oz]], [d[0], 0, d[1]],
            [[u0, y0 / TILE_SPAN], [u1, y0 / TILE_SPAN], [u1, y1 / TILE_SPAN], [u0, y1 / TILE_SPAN]], [lo, lo, hi, hi])
        }
        if (self > other) {
          wall(t === 'sand' ? 'sand' : 'cliff', other, self, 0.6, 1)
          if (t === 'grass') {
            layer('fringe').add(
              [[ax + d[0] * 0.02, self - FRINGE, az + d[1] * 0.02], [bx + d[0] * 0.02, self - FRINGE, bz + d[1] * 0.02], [bx + d[0] * 0.02, self, bz + d[1] * 0.02], [ax + d[0] * 0.02, self, az + d[1] * 0.02]],
              [0, 0.8, 0.6], [[u0, 0], [u1, 0], [u1, 1], [u0, 1]], [0.9, 0.9, 1, 1])
          }
        }
        if (t === 'bridge' && nt === 'water') wall('wood', h - 0.2, h + 0.02, 0.6, 0.9)

        // 平面鬚邊：由鄰格往本格內延伸，打散方格邊界
        const spill = (key: GroundKey, y: number, width: number) => {
          layer(key).add(
            [[ax, y, az], [bx, y, bz], [bx - d[0] * width, y, bz - d[1] * width], [ax - d[0] * width, y, az - d[1] * width]],
            [0, 1, 0], [[u0, 1], [u1, 1], [u1, 0], [u0, 0]], [tone(ax, az), tone(bx, bz), tone(bx, bz), tone(ax, az)])
        }
        if (nt === 'grass' && t !== 'grass' && t !== 'water' && t !== 'bridge' && height(nx, nz) === h) spill('fringe', h + 0.012, FRINGE)
        if (t === 'water' && nt !== 'water' && nt !== 'bridge') spill('foam', h + WATER_Y + 0.012, 0.3)
      }
    }
  }

  const group = new THREE.Group()
  for (const [key, quads] of layers) {
    const mesh = new THREE.Mesh(quads.build(), materials[key])
    mesh.name = `ground:${key}`
    mesh.receiveShadow = true
    mesh.castShadow = key === 'cliff' || key === 'grass' || key === 'stone' || key === 'wood'
    if (key === 'water') mesh.renderOrder = 1
    if (key === 'foam') mesh.renderOrder = 2
    group.add(mesh)
  }
  return group
}

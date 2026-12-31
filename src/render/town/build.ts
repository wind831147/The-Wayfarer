import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { createRng } from '../../core/index.ts'
import { pixelTexture } from '../atlas.ts'
import { PPU, toTexture } from '../pixel.ts'
import * as paint from './paint.ts'

/** 瓦房、竹林、老樟樹這些大東西的造型。做法照畫風樣張 docs/art-samples/src/build.ts 搬進來，面數減過。 */
export type V3 = [number, number, number]

export type Mats = ReturnType<typeof createMats>
/** 小物自己發多少光。夜裡再高，竹篩和紙會像自己在發光。 */
const GLOW = { day: 0.1, night: 0.34 }

/** 一張地圖共用的一套材質，換地圖時跟著場景一起釋放。 */
export function createMats(night = false) {
  const tile = (canvas: HTMLCanvasElement, extra: THREE.MeshLambertMaterialParameters = {}) => new THREE.MeshLambertMaterial({ map: toTexture(canvas, true), ...extra })
  const flat = (color: string) => new THREE.MeshLambertMaterial({ color })
  const cards = new Map<string, THREE.MeshLambertMaterial>()
  return {
    /** public/props/ 裡的一張圖，畫成立牌用。 */
    card(image: string): THREE.MeshLambertMaterial {
      let mat = cards.get(image)
      if (!mat) {
        const map = pixelTexture(`props/${image}.png`)
        cards.set(image, mat = new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, shadowSide: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: night ? GLOW.night : GLOW.day }))
      }
      return mat
    },
    plaster: tile(paint.plasterTile(), { side: THREE.DoubleSide }), wood: tile(paint.woodTile()), post: tile(paint.postTile()),
    roof: tile(paint.roofTile(), { side: THREE.DoubleSide }), rib: tile(paint.ribTile()), stone: tile(paint.stoneTile(paint.W.tomb, 71, 0.24)),
    culm: tile(paint.culmTile()), bark: tile(paint.barkTile()), grave: tile(paint.graveStone()), turf: tile(paint.stoneTile(paint.W.grass, 31, 0.3)),
    straw: tile(paint.stoneTile(paint.W.straw, 41, 0)), leaf: tile(paint.stoneTile(paint.W.tea, 52, 0)),
    cap: flat('#8e979a'), clay: flat('#8a5a3a'), glaze: flat('#5d6d74'), dark: flat('#15181b'), iron: flat('#33383b'), porcelain: flat('#dfe6e4'), paper: flat('#e9e2cf'), cloth: flat('#7d8f95'),
  }
}

/** 小物的圖：一格多大、對準地面（或牆、桌面）的那一點、共有幾個樣子。 */
export const PROPS = {
  teacup: { cell: [16, 13], anchor: [8, 10], states: 1 },
  'tea-tray': { cell: [96, 44], anchor: [48, 36], states: 2 },
  'tea-pile': { cell: [40, 21], anchor: [20, 14], states: 3 },
  'paper-loose': { cell: [30, 16], anchor: [15, 12], states: 3 },
  target: { cell: [104, 70], anchor: [40, 62], states: 2 },
  sprig: { cell: [22, 28], anchor: [7, 23], states: 2 },
  'gate-holes': { cell: [101, 11], anchor: [50, 5], states: 1 },
  'gate-lock': { cell: [44, 36], anchor: [22, 9], states: 3 },
  'water-jar': { cell: [46, 46], anchor: [23, 42], states: 1 },
  // 背包圖示，平放在桌上用
  inkstone: { cell: [24, 24], anchor: [12, 12], states: 1, icon: true },
  medicine: { cell: [24, 24], anchor: [12, 12], states: 1, icon: true },
  'paper-tray': { cell: [92, 44], anchor: [46, 40], states: 1 },
  dice: { cell: [24, 24], anchor: [12, 20], states: 1, icon: true },
  basket: { cell: [24, 24], anchor: [12, 22], states: 1, icon: true },
  jar: { cell: [60, 44], anchor: [30, 38], states: 3 },
  'jar-lid': { cell: [30, 18], anchor: [15, 15], states: 2 },
  bundle: { cell: [56, 32], anchor: [28, 27], states: 2 },
  'stone-table': { cell: [100, 44], anchor: [50, 40], states: 1 },
  'grave-lamp': { cell: [30, 32], anchor: [13, 28], states: 3 },
  buckets: { cell: [76, 34], anchor: [38, 30], states: 2 },
  umbrella: { cell: [24, 24], anchor: [12, 23], states: 1, icon: true },
  shoes: { cell: [24, 24], anchor: [12, 20], states: 1, icon: true },
  'dug-soil': { cell: [120, 30], anchor: [60, 24], states: 2 },
} as const
/** PROPS 的一張圖放在 public/props/ 的哪裡。 */
export const propPath = (image: keyof typeof PROPS): string => `${'icon' in PROPS[image] ? 'icons' : 'field'}/${image}`

/** 一張小物的立牌，錨點放在 (x, y, z)。state 是第幾個樣子。 */
export function propCard(M: Mats, image: keyof typeof PROPS, [x, y, z]: V3, state = 0): THREE.Mesh {
  const { cell: [w, h], anchor: [ax, ay], states } = PROPS[image]
  const geo = new THREE.PlaneGeometry(w / PPU, h / PPU)
  const uv = geo.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) {
    uv.setX(i, (uv.getX(i) + state) / states)
    geo.attributes.normal.setXYZ(i, -0.1, 0.75, 0.65)
  }
  const m = new THREE.Mesh(geo, M.card(propPath(image)))
  m.position.set(x + (w / 2 - ax) / PPU, y + (ay - h / 2) / PPU, z)
  m.castShadow = true
  return m
}

/** 同一張圖的立牌合成一個網格。法線可自訂：葉叢用球面法線，受光才有體積。 */
export class Cards {
  private pos: number[] = []
  private nor: number[] = []
  private uv: number[] = []
  private col: number[] = []
  private idx: number[] = []
  private readonly canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
  }

  /** (x,y,z) 為底邊中央；center 為 true 時改為圖中央。 */
  add(x: number, y: number, z: number, o: { yaw?: number; roll?: number; scale?: number; normal?: V3; tint?: number; center?: boolean; flip?: boolean } = {}): this {
    const { yaw = 0, roll = 0, scale = 1, normal = [-0.1, 0.75, 0.65], tint = 1, center = false, flip = false } = o
    const w = (this.canvas.width / PPU) * scale
    const h = (this.canvas.height / PPU) * scale
    const base = this.pos.length / 3
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const lx = (u - 0.5) * w
      const ly = (center ? v - 0.5 : v) * h
      const rx = lx * Math.cos(roll) - ly * Math.sin(roll)
      const ry = lx * Math.sin(roll) + ly * Math.cos(roll)
      this.pos.push(x + rx * Math.cos(yaw), y + ry, z - rx * Math.sin(yaw))
      this.nor.push(...normal)
      this.uv.push(flip ? 1 - u : u, v)
      this.col.push(tint, tint, tint)
    }
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
    return this
  }

  build(shadow = true): THREE.Mesh {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setIndex(this.idx)
    const map = toTexture(this.canvas)
    const mat = new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, vertexColors: true, shadowSide: THREE.DoubleSide })
    const m = new THREE.Mesh(g, mat)
    m.castShadow = shadow
    m.receiveShadow = true
    return m
  }
}

/** 依世界尺寸鋪貼圖的方盒；span 為貼圖涵蓋的格數。 */
export function box(w: number, h: number, d: number, mat: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0, span = 4): THREE.Mesh {
  const g = new THREE.BoxGeometry(w, h, d)
  const uv = g.attributes.uv
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]
  for (let f = 0; f < 6; f++) for (let i = f * 4; i < f * 4 + 4; i++) uv.setXY(i, (uv.getX(i) * dims[f][0]) / span + x * 0.13, (uv.getY(i) * dims[f][1]) / span)
  const m = new THREE.Mesh(g, mat)
  m.position.set(x, y + h / 2, z)
  m.castShadow = m.receiveShadow = true
  return m
}

export function tube(points: V3[], r: number, mat: THREE.Material, uScale = 1, vScale = 1, seg = 24, sides = 7, taper = 1): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
  const g = new THREE.TubeGeometry(curve, seg, r, sides, false)
  const uv = g.attributes.uv
  const p = g.attributes.position
  const len = curve.getLength()
  for (let i = 0; i < uv.count; i++) {
    const k = uv.getX(i)
    if (taper !== 1) {
      const c = curve.getPointAt(Math.min(1, k))
      const s = 1 + (taper - 1) * k
      p.setXYZ(i, c.x + (p.getX(i) - c.x) * s, c.y + (p.getY(i) - c.y) * s, c.z + (p.getZ(i) - c.z) * s)
    }
    uv.setXY(i, uv.getY(i) * uScale, k * len * vScale)
  }
  const m = new THREE.Mesh(g, mat)
  m.castShadow = m.receiveShadow = true
  return m
}

export function norm([x, y, z]: V3): V3 {
  const l = Math.hypot(x, y, z) || 1
  return [x / l, y / l, z / l]
}

/** 灰瓦坡頂：屋面內凹、四角起翹；每壟筒瓦都是真的幾何，低角度的光才有節奏。 */
export function tileRoof(M: Mats, w: number, d: number, rise: number, lift: number): THREE.Group {
  const g = new THREE.Group()
  const L = w / 2
  const D = d / 2
  const at = (s: number, t: number, side: 1 | -1): V3 => {
    const corner = Math.pow(Math.abs(s), 3.6)
    return [s * L * (1 + 0.035 * t * t * corner), rise * (1 - (1.42 * t - 0.42 * t * t)) + lift * corner * t * t + 0.16 * Math.pow(Math.abs(s), 4), side * D * t * (1 + 0.07 * corner * t)]
  }
  const NS = 24
  const NT = 6
  for (const side of [1, -1] as const) {
    for (const under of [false, true]) {
      const pos: number[] = []
      const uv: number[] = []
      const idx: number[] = []
      for (let j = 0; j <= NT; j++) for (let i = 0; i <= NS; i++) {
        const p = at((i / NS) * 2 - 1, j / NT, side)
        pos.push(p[0], p[1] - (under ? 0.13 : 0), p[2])
        uv.push(p[0] / 4, (-(j / NT) * D * 1.25) / 4)
      }
      for (let j = 0; j < NT; j++) for (let i = 0; i < NS; i++) {
        const a = j * (NS + 1) + i
        const flip = (side === 1) !== under
        idx.push(...(flip ? [a, a + NS + 1, a + 1, a + 1, a + NS + 1, a + NS + 2] : [a, a + 1, a + NS + 1, a + 1, a + NS + 2, a + NS + 1]))
      }
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
      geo.setIndex(idx)
      geo.computeVertexNormals()
      const m = new THREE.Mesh(geo, under ? M.wood : M.roof)
      m.castShadow = m.receiveShadow = true
      g.add(m)
    }
    // 筒瓦與瓦當
    const ribs: THREE.BufferGeometry[] = []
    const caps: THREE.BufferGeometry[] = []
    const n = Math.round(w / 0.34)
    for (let i = 0; i <= n; i++) {
      const s = (i / n) * 2 - 1
      const pts = Array.from({ length: 6 }, (_, j) => new THREE.Vector3(...at(s, j / 5, side)).add(new THREE.Vector3(0, 0.04, 0)))
      const tubeGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 6, 0.082, 5, false)
      const u = tubeGeo.attributes.uv
      for (let k = 0; k < u.count; k++) u.setXY(k, u.getY(k), (u.getX(k) * D * 1.25) / 4)
      ribs.push(tubeGeo)
      const cap = new THREE.CylinderGeometry(0.1, 0.1, 0.07, 8)
      cap.rotateX(Math.PI / 2)
      const e = at(s, 1, side)
      cap.translate(e[0], e[1] + 0.03, e[2] + side * 0.02)
      caps.push(cap)
    }
    for (const [list, mat] of [[ribs, M.rib], [caps, M.cap]] as const) {
      const m = new THREE.Mesh(mergeGeometries(list), mat)
      m.castShadow = m.receiveShadow = true
      g.add(m)
    }
    // 垂脊
    for (const s of [-1, 1]) g.add(tube(Array.from({ length: 7 }, (_, j): V3 => { const p = at(s, j / 6, side); return [p[0], p[1] + 0.09, p[2]] }), 0.12, M.rib, 1, 0.25, 12, 6))
  }
  // 正脊：兩端收成小鰭
  const ridge = Array.from({ length: 13 }, (_, i): V3 => { const p = at((i / 12) * 2 - 1, 0, 1); return [p[0], p[1] + 0.12, 0] })
  g.add(tube(ridge, 0.17, M.rib, 1, 0.25, 30, 6))
  for (const s of [-1, 1]) {
    const e = at(s, 0, 1)
    g.add(tube([[e[0] - s * 0.2, e[1] + 0.12, 0], [e[0] + s * 0.16, e[1] + 0.26, 0], [e[0] + s * 0.34, e[1] + 0.56, 0], [e[0] + s * 0.2, e[1] + 0.78, 0]], 0.14, M.rib, 1, 0.25, 10, 6, 0.4))
  }
  return g
}

/** 白牆灰瓦的房子；原點在正面牆腳中央，朝 +z。 */
export function house(M: Mats, o: { w: number; h: number; d: number; bays: string; rise?: number; seed: number; lift?: number }): THREE.Group {
  const { w, h, d, bays, seed, rise = d * 0.42, lift = 0.8 } = o
  const g = new THREE.Group()
  const wall = (canvas: HTMLCanvasElement) => new THREE.MeshLambertMaterial({ map: toTexture(canvas) })
  const flank = wall(paint.facade(d, h, 'p', seed + 5))
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [flank, flank, M.plaster, M.plaster, wall(paint.facade(w, h, bays, seed)), M.plaster])
  const uv = body.geometry.attributes.uv
  for (let i = 8; i < 16; i++) uv.setXY(i, uv.getX(i) * (d / 4), uv.getY(i) * (h / 4))
  body.position.set(0, h / 2, -d / 2)
  body.castShadow = body.receiveShadow = true
  g.add(body)
  // 山牆三角
  const shape = new THREE.Shape([[-d / 2, 0], [d / 2, 0], [0, rise * 1.02]].map(([x, y]) => new THREE.Vector2(x, y)))
  for (const s of [-1, 1]) {
    const tri = new THREE.Mesh(new THREE.ShapeGeometry(shape), M.plaster)
    const tuv = tri.geometry.attributes.uv
    for (let i = 0; i < tuv.count; i++) tuv.setXY(i, tuv.getX(i) / 4, tuv.getY(i) / 4)
    tri.rotation.y = (s * Math.PI) / 2
    tri.position.set((s * w) / 2, h - 0.02, -d / 2)
    tri.castShadow = true
    g.add(tri)
  }
  const top = tileRoof(M, w + 1.4, d + 1.6, rise + 0.35, lift)
  top.position.set(0, h + 0.02, -d / 2)
  g.add(top)
  // 簷下椽子與橫枋
  for (let x = -w / 2; x <= w / 2; x += 0.5) g.add(box(0.1, 0.1, 0.8, M.wood, x, h + 0.02, 0.36))
  g.add(box(w + 0.4, 0.2, 0.18, M.wood, 0, h - 0.12, 0.1), box(w + 0.3, 0.12, 0.5, M.stone, 0, -0.02, 0.2))
  for (let i = 0; i <= bays.length; i++) g.add(box(0.2, h, 0.2, M.post, -w / 2 + (i / bays.length) * w, 0.1, 0.34))
  return g
}

/** 一叢竹子。竹竿是幾何，竹葉是立牌。 */
export function bambooClump(M: Mats, spots: { x: number; y: number; z: number; h?: number }[], seed: number, density = 1, leafFrom = 0.36): THREE.Group {
  const g = new THREE.Group()
  const rng = createRng(seed)
  const sprays = [0, 1, 2].map((i) => new Cards(paint.bambooSpray(seed * 10 + i)))
  const stems: THREE.BufferGeometry[] = []
  for (const s of spots) {
    const h = s.h ?? 8 + rng() * 3.5
    const lean = (rng() - 0.5) * 1.5
    const bow = (rng() - 0.3) * 2.2
    const at = (k: number): V3 => [s.x + lean * k + bow * k * k * k, s.y + h * k - Math.abs(bow) * 0.35 * k ** 4, s.z + (rng() - 0.5) * 0.02]
    const curve = new THREE.CatmullRomCurve3(Array.from({ length: 7 }, (_, i) => new THREE.Vector3(...at(i / 6))))
    const r = 0.1 + rng() * 0.05
    const geo = new THREE.TubeGeometry(curve, 7, r, 5, false)
    const uv = geo.attributes.uv
    const p = geo.attributes.position
    for (let i = 0; i < uv.count; i++) {
      const k = uv.getX(i)
      const c = curve.getPointAt(Math.min(1, k))
      const t = 1 - k * 0.65
      p.setXYZ(i, c.x + (p.getX(i) - c.x) * t, c.y + (p.getY(i) - c.y) * t, c.z + (p.getZ(i) - c.z) * t)
      uv.setXY(i, uv.getY(i), k * h * 1.05 + s.x)
    }
    stems.push(geo)
    const n = Math.round((9 + h * 0.8) * density)
    for (let i = 0; i < n; i++) {
      const k = leafFrom + (1.02 - leafFrom) * Math.pow(rng(), 0.8)
      const [x, y, z] = at(Math.min(1, k))
      const side = rng() < 0.5 ? -1 : 1
      const reach = (1.15 - k) * 1.5
      const dx = side * rng() * reach
      sprays[Math.floor(rng() * 3)].add(x + dx, y - rng() * 0.4, z + (rng() - 0.45) * reach, { center: true, yaw: (rng() - 0.5) * 0.9, roll: side * -0.25 + (rng() - 0.5) * 0.5, normal: norm([dx * 0.5 - 0.15, 0.62, 0.55 + rng() * 0.3]), tint: 0.62 + 0.42 * k, flip: rng() > 0.5 })
    }
  }
  const stem = new THREE.Mesh(mergeGeometries(stems), M.culm)
  stem.castShadow = stem.receiveShadow = true
  g.add(stem, ...sprays.map((s) => s.build()))
  return g
}

/** 老樟樹，原點在樹幹底部中央。 */
export function camphorTree(M: Mats, seed: number): THREE.Group {
  const g = new THREE.Group()
  const rng = createRng(seed)
  // 樹幹：根部裂成板根，往上略斜
  const rings = 26
  const sides = 26
  const H = 5
  const geo = new THREE.CylinderGeometry(1, 1, H, sides, rings, true)
  const p = geo.attributes.position
  const uv = geo.attributes.uv
  const axis = (k: number) => [Math.sin(k * 2.2) * 0.35 + k * 0.35, k * -0.1]
  for (let i = 0; i < p.count; i++) {
    const k = p.getY(i) / H + 0.5
    const a = Math.atan2(p.getZ(i), p.getX(i))
    const lobes = 0.5 + 0.5 * Math.cos(a * 6 + 0.6 + Math.sin(a * 2))
    const r = 1.35 - k * 0.5 + Math.exp(-k * 8) * (0.3 + lobes * 1.3) + Math.sin(a * 5 + k * 5) * 0.09 + (k > 0.75 ? (k - 0.75) * -1.4 : 0)
    const [ax, az] = axis(k)
    p.setXYZ(i, ax + Math.cos(a) * r, k * H - 0.15, az + Math.sin(a) * r)
    uv.setXY(i, uv.getX(i) * 1.5, (k * H) / 6)
  }
  geo.computeVertexNormals()
  const trunk = new THREE.Mesh(geo, M.bark)
  trunk.castShadow = trunk.receiveShadow = true
  g.add(trunk)
  // 樹冠由幾團葉球組成，中間留空看得到枝幹
  const blobs: [number, number, number, number, number][] = [
    // x, y, z, 半徑, 掛在哪根主枝
    [-0.4, 9.7, -0.6, 2.9, 1], [-4.2, 8.1, 0, 2.4, 0], [4.6, 8.5, -0.2, 2.6, 2], [-2.2, 11, -1, 2.3, 1], [2.4, 11.2, -1, 2.4, 1],
    [-6.9, 6.7, 0.5, 1.9, 0], [7.6, 6.9, 0.4, 2, 2], [1.7, 7.9, 1.6, 1.9, 2], [-2.2, 8.6, 1.5, 1.9, 0], [5.8, 10.2, -0.8, 1.8, 2], [-5.4, 9.8, -0.8, 1.7, 0], [-4.7, 6.3, 1.4, 1.4, 0], [4.8, 6.6, 1.5, 1.5, 2],
  ]
  // 三根主枝先往上長再張開，外圍枝條從主枝分出
  const limbs: V3[] = [[-2.5, 6.1, 0.3], [0.5, 7.6, -0.4], [3, 6.3, 0.2]]
  for (const l of limbs) g.add(tube([[axis(0.7)[0] + l[0] * 0.08, 3.4, 0], [axis(0.9)[0] + l[0] * 0.42, 4.7, l[2] * 0.4], l], 0.62, M.bark, 1.5, 1 / 6, 14, 10, 0.55))
  const clumps = [0, 1, 2, 3].map((i) => new Cards(paint.leafClump(paint.W.camphor, seed + i, 46 + (i % 2) * 6, 38)))
  for (const [bx, by, bz, r, limb] of blobs) {
    const [lx, ly, lz] = limbs[limb]
    g.add(tube([[lx * 0.9, ly - 0.4, lz], [(lx + bx) / 2, (ly + by) / 2 - 0.1, (lz + bz) / 2], [bx, by - r * 0.1, bz]], 0.3, M.bark, 1.5, 1 / 6, 14, 8, 0.3))
    const n = Math.round(r * r * 6)
    for (let i = 0; i < n; i++) {
      const u = rng() * 2 - 1
      const a = rng() * Math.PI * 2
      const q = Math.sqrt(1 - u * u)
      const d: V3 = [q * Math.cos(a), u, q * Math.sin(a)]
      if (d[2] < -0.45) continue
      const k = 0.62 + 0.38 * Math.pow(rng(), 0.6)
      const tint = Math.min(1.08, 0.5 + 0.34 * (d[1] * 0.5 + 0.5) + 0.26 * k)
      clumps[Math.floor(rng() * 4)].add(bx + d[0] * r * k * 1.08, by + d[1] * r * k * 0.74, bz + d[2] * r * k, { center: true, yaw: (rng() - 0.5) * 0.7 + d[0] * 0.5, roll: (rng() - 0.5) * 0.9, normal: norm([d[0], d[1] * 1.1 + 0.25, d[2] * 0.8 + 0.25]), tint, flip: rng() > 0.5 })
    }
  }
  g.add(...clumps.map((c) => c.build()))
  return g
}

/** 把同一種材質的零件合成一個網格，一棟房子從上百次繪製降到幾次。 */
export function fuse(group: THREE.Object3D): THREE.Group {
  const parts = new Map<THREE.Material, { geometries: THREE.BufferGeometry[]; cast: boolean }>()
  const out = new THREE.Group()
  group.updateMatrixWorld(true)
  group.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    if (Array.isArray(o.material) || o.geometry.attributes.color) {
      // 每面不同材質、或帶頂點色的立牌，維持原樣
      const copy = new THREE.Mesh(o.geometry.applyMatrix4(o.matrixWorld), o.material)
      copy.castShadow = o.castShadow
      copy.receiveShadow = o.receiveShadow
      out.add(copy)
      return
    }
    const g: THREE.BufferGeometry = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()
    o.geometry.dispose()
    g.applyMatrix4(o.matrixWorld)
    const part = parts.get(o.material) ?? { geometries: [], cast: false }
    part.geometries.push(g)
    part.cast ||= o.castShadow
    parts.set(o.material, part)
  })
  for (const [material, { geometries, cast }] of parts) {
    const mesh = new THREE.Mesh(mergeGeometries(geometries), material)
    mesh.castShadow = cast
    mesh.receiveShadow = true
    out.add(mesh)
  }
  return out
}

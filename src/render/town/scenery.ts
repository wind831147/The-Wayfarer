import * as THREE from 'three'
import type { Build, BuildKind, GameMap } from '../../content/maps/index.ts'
import { createRng, hash2, noise2 } from '../../core/index.ts'
import { PPU, toTexture } from '../pixel.ts'
import { bambooClump, box, camphorTree, Cards, createMats, fuse, house, type Mats, tileRoof, tube, type V3 } from './build.ts'
import * as paint from './paint.ts'
import { SeeThrough } from './see-through.ts'

/** 房子的簷高。角色 2.3 格高，再低就碰頭。 */
const EAVES = 3.4

export interface Scenery {
  object: THREE.Group
  materials: Mats
  /** 遠遠就看得到的燈：平常一樣被霧遮住，霧往後推時不吃霧。 */
  beacons: THREE.Object3D[]
  /** 需要點光源的地方。 */
  lamps: { pos: THREE.Vector3; color: string; power: number }[]
  /** 擋到主角的房子與竹葉會變淡。 */
  seeThrough: SeeThrough
}

type Maker = (M: Mats, b: Build, seed: number) => THREE.Object3D
const group = (...parts: THREE.Object3D[]) => { const g = new THREE.Group(); g.add(...parts); return g }
const barrel = (M: THREE.Material, r0: number, r1: number, h: number, x: number, y: number, z: number, sides = 12) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, sides), M)
  m.position.set(x, y + h / 2, z)
  m.castShadow = m.receiveShadow = true
  return m
}
/** 圓竹篩，平放。 */
const tray = (M: Mats, x: number, y: number, z: number, r: number) => group(barrel(M.straw, r, r, 0.05, x, y, z, 16), barrel(M.post, r + 0.04, r + 0.04, 0.13, x, y - 0.05, z, 16))

/** 一塊有字也沒有的石碑，後面一個小土丘。 */
const grave: Maker = (M, _b, seed) => {
  const g = new THREE.Group()
  const w = 0.82 + (seed % 5) * 0.03
  const h = 1.25 + (seed % 7) * 0.045
  const shape = new THREE.Shape()
  shape.moveTo(-w / 2, 0)
  shape.lineTo(-w / 2, h - w * 0.36)
  shape.quadraticCurveTo(-w / 2, h, 0, h)
  shape.quadraticCurveTo(w / 2, h, w / 2, h - w * 0.36)
  shape.lineTo(w / 2, 0)
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.035, bevelSegments: 1 })
  const { position: p, uv } = geo.attributes
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + p.getZ(i)) / 4 + seed * 0.21, p.getY(i) / 4)
  const slab = new THREE.Mesh(geo, M.grave)
  slab.castShadow = true
  slab.rotation.set(-0.04, 0, ((seed % 5) - 2) * 0.022)
  slab.position.set(0.5, 0, 0.5)
  const mound = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)
  mound.scale(w * 0.72, h * 0.5, 0.72)
  const { position: mp, uv: mu } = mound.attributes
  for (let i = 0; i < mp.count; i++) mu.setXY(i, mp.getX(i) / 4 + seed * 0.17, (mp.getY(i) * 1.3 - mp.getZ(i) * 0.5) / 4 + seed * 0.11)
  const hill = new THREE.Mesh(mound, M.turf)
  hill.position.set(0.5, 0, 0.1)
  hill.castShadow = true
  g.add(slab, box(w + 0.42, 0.16, 0.6, M.grave, 0.5, -0.03, 0.62), hill)
  return g
}

const fence: Maker = (M, { size: [w] }) => {
  const g = new THREE.Group()
  for (let i = 0; i <= w * 3; i++) g.add(tube([[i / 3, 0, 0.5], [i / 3 + 0.02, 0.6, 0.5], [i / 3, 1.05 + hash2(i, 2, 5) * 0.2, 0.5]], 0.045, M.culm, 1, 1, 2, 5))
  for (const y of [0.35, 0.85]) g.add(tube([[-0.1, y, 0.56], [w / 2, y + 0.02, 0.56], [w + 0.1, y, 0.56]], 0.04, M.culm, 1, 1, 6, 5))
  return g
}

const wall: Maker = (M, { size: [w, d], h = 2.3 }) => {
  const g = group(box(w, h, Math.min(d, 0.5), M.plaster, w / 2, 0, d / 2))
  if (d > w) {
    // 南北向的牆：薄的那一面朝東西
    const side = group(box(0.5, h, d, M.plaster, w / 2, 0, d / 2), box(0.6, 0.5, d, M.stone, w / 2, 0, d / 2))
    const cap = tileRoof(M, d + 0.2, 1.1, 0.34, 0.05)
    cap.rotation.y = Math.PI / 2
    cap.position.set(w / 2, h, d / 2)
    return group(side, cap)
  }
  const cap = tileRoof(M, w + 0.2, 1.1, 0.34, 0.05)
  cap.position.set(w / 2, h, d / 2)
  g.add(cap, box(w, 0.5, 0.6, M.stone, w / 2, 0, d / 2))
  return g
}

/** 廢宅門樓。門楣橫木上一排小洞，孩子插竹枝記輸贏。 */
const gate: Maker = (M, { size: [w, d], h = 3.5, open = 3 }) => {
  const side = (w - open) / 2
  const g = group(
    box(side, h, d, M.plaster, side / 2, 0, d / 2), box(side, h, d, M.plaster, w - side / 2, 0, d / 2),
    box(side + 0.1, 0.6, d + 0.2, M.stone, side / 2, 0, d / 2), box(side + 0.1, 0.6, d + 0.2, M.stone, w - side / 2, 0, d / 2),
    box(open + 0.2, h - 2.6, d * 0.7, M.plaster, w / 2, 2.6, d / 2),
    box(open + 2.6, 0.36, 0.3, M.wood, w / 2, 2.3, d + 0.02),
  )
  for (const x of [side - 0.1, w - side + 0.1]) g.add(box(0.3, 2.7, 0.3, M.post, x, 0, d + 0.02))
  for (let i = 0; i < 11; i++) g.add(box(0.12, 0.12, 0.04, M.dark, HOLES.x + i * HOLES.gap - 26, HOLES.y - 0.06, d + 0.18))
  const top = tileRoof(M, w + 1.4, d + 1.8, 1.35, 0.8)
  top.position.set(w / 2, h, d / 2)
  g.add(top)
  for (let x = 0; x <= w; x += 0.5) g.add(box(0.1, 0.1, 0.7, M.wood, x, h - 0.02, d + 0.4))
  return g
}
/** 門楣上的小洞在哪裡，單位是格（世界座標的 x）。插竹枝也用這個位置。 */
export const HOLES = { x: 28.55, gap: 0.39, y: 2.48 }

/** 擺設：矮矮一件，原點在西北角。 */
const FURNITURE: Partial<Record<BuildKind, Maker>> = {
  grave, fence, wall, gate,
  desk: (M, { size: [w] }) => group(box(w - 0.1, 0.09, 0.8, M.wood, w / 2, 0.92, 0.5), ...[0.15, w - 0.15].flatMap((x) => [box(0.1, 0.92, 0.1, M.post, x, 0, 0.2), box(0.1, 0.92, 0.1, M.post, x, 0, 0.8)])),
  table: (M, { size: [w] }) => group(barrel(M.stone, 0.32, 0.26, 0.8, w / 2, 0, 0.5), barrel(M.stone, 0.85, 0.85, 0.14, w / 2, 0.8, 0.5, 18)),
  vat: (M) => group(barrel(M.glaze, 0.34, 0.5, 1.05, 0.5, 0, 0.5, 16), barrel(M.dark, 0.42, 0.42, 0.02, 0.5, 1.045, 0.5, 16), barrel(M.glaze, 0.53, 0.53, 0.1, 0.5, 0.96, 0.5, 16)),
  urn: (M) => group(barrel(M.clay, 0.26, 0.4, 0.55, 0.5, 0, 0.5, 14), barrel(M.clay, 0.4, 0.22, 0.25, 0.5, 0.55, 0.5, 14), barrel(M.clay, 0.28, 0.28, 0.07, 0.5, 0.8, 0.5, 14)),
  firewood: (M, { size: [w, d] }, seed) => {
    const g = new THREE.Group()
    for (let row = 0; row < 6; row++) for (let i = 0; i < w * 3; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, d - 0.5, 6), hash2(i, row, seed) > 0.4 ? M.bark : M.wood)
      log.rotation.x = Math.PI / 2
      log.position.set(0.2 + i / 3 + (row % 2) * 0.12, 0.14 + row * 0.21, d / 2)
      log.castShadow = true
      g.add(log)
    }
    return g
  },
  pile: (M, { size: [w, d], h = 1.2 }, seed) => {
    const g = new THREE.Group()
    for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) {
      const tall = h * (0.7 + hash2(x, z, seed) * 0.5)
      if (hash2(z, x, seed + 3) > 0.45) g.add(barrel(M.straw, 0.36, 0.45, tall * 0.8, x + 0.5, 0, z + 0.5, 9), barrel(M.post, 0.47, 0.47, 0.08, x + 0.5, tall * 0.76, z + 0.5, 9))
      else for (let k = 0; k < tall / 0.24; k++) g.add(box(0.95, 0.22, 0.22 + hash2(k, x, z) * 0.6, k % 2 ? M.bark : M.wood, x + 0.5, k * 0.23, z + 0.5))
    }
    return g
  },
  baskets: (M, { size: [w], h = 1.6 }) => group(...Array.from({ length: w }, (_, i) => [barrel(M.straw, 0.34, 0.45, h * 0.52, i + 0.5, 0, 0.5, 10), barrel(M.straw, 0.3, 0.42, h * 0.46, i + 0.5, h * 0.53, 0.5, 10), barrel(M.leaf, 0.38, 0.3, 0.12, i + 0.5, h * 0.98, 0.5, 10)]).flat()),
  posts: (M) => group(...[0, 0.95].map((k) => box(0.14, 2.3, 0.14, M.post, k, 0, k * 1.1)), tube([[0, 2.15, 0], [0.48, 2.02, 0.52], [0.95, 2.15, 1.05]], 0.02, M.straw, 1, 1, 6, 4)),
  sieve: (M, { size: [w] }) => group(...Array.from({ length: w }, (_, i) => tray(M, i + 0.5, 0.62, 0.5, 0.47)), ...[0.12, w - 0.12].flatMap((x) => [box(0.09, 0.62, 0.09, M.post, x, 0, 0.2), box(0.09, 0.62, 0.09, M.post, x, 0, 0.8)]), box(w, 0.07, 0.08, M.post, w / 2, 0.52, 0.2), box(w, 0.07, 0.08, M.post, w / 2, 0.52, 0.8)),
  post: (M, { h = 3.2 }) => group(box(0.34, h, 0.34, M.post, 0.5, 0, 0.5), box(0.6, 0.2, 0.6, M.stone, 0.5, 0, 0.5)),
  wok: (M) => group(barrel(M.stone, 0.48, 0.44, 0.6, 0.5, 0, 0.5, 10), barrel(M.iron, 0.3, 0.5, 0.2, 0.5, 0.6, 0.5, 14), barrel(M.dark, 0.44, 0.44, 0.02, 0.5, 0.79, 0.5, 14)),
  well: (M, { size: [w] }) => group(barrel(M.stone, 0.72, 0.66, 0.85, w / 2, 0, 0.5, 14), barrel(M.dark, 0.46, 0.46, 0.02, w / 2, 0.85, 0.5, 14), box(0.12, 2.1, 0.12, M.post, 0.1, 0, 0.5), box(0.12, 2.1, 0.12, M.post, w - 0.1, 0, 0.5), box(w + 0.2, 0.14, 0.14, M.post, w / 2, 1.95, 0.5)),
  sty: (M, { size: [w, d] }) => group(box(w, 0.75, 0.1, M.wood, w / 2, 0, 0.05), box(w, 0.75, 0.1, M.wood, w / 2, 0, d - 0.05), box(0.1, 0.75, d, M.wood, 0.05, 0, d / 2), box(0.1, 0.75, d, M.wood, w - 0.05, 0, d / 2), box(w - 0.2, 0.1, d - 0.2, M.straw, w / 2, 0, d / 2)),
  garden: (M, { size: [w, d] }) => group(...Array.from({ length: d }, (_, i) => box(w - 0.3, 0.16, 0.6, M.straw, w / 2, 0, i + 0.5))),
  eaves: (M, { size: [w, d], h = EAVES }) => {
    const top = tileRoof(M, w + 0.6, d + 0.6, 2, 0.5)
    top.position.set(w / 2, h, d / 2)
    return group(top, ...[0.2, w - 0.2].map((x) => box(0.24, h, 0.24, M.post, x, 0, d - 0.2)))
  },
}

/** 高到會擋住人的擺設。 */
const TALL = new Set<BuildKind>(['gate', 'wall', 'eaves'])

/** 一團光暈，永遠朝著鏡頭。不吃霧，遠遠看也是一盞燈。 */
export function halo(size: number, opacity: number, color = '#ffb45e'): THREE.Sprite {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')!
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'rgba(255,255,255,0.9)')
  grad.addColorStop(0.25, 'rgba(255,255,255,0.32)')
  grad.addColorStop(0.6, 'rgba(255,255,255,0.08)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 64, 64)
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))
  s.scale.setScalar(size)
  s.renderOrder = 6
  return s
}

/** 依配方把房屋、草木、擺設擺上去。night 時有人的那一家窗戶亮著。 */
export function buildScenery(map: GameMap, night: boolean): Scenery {
  const M = createMats()
  const object = new THREE.Group()
  const lamps: Scenery['lamps'] = []
  const beacons: THREE.Object3D[] = []
  const seeThrough = new SeeThrough()
  const { builds = [], seed } = map.recipe
  const ground = (x: number, z: number) => map.height[map.idx(Math.min(map.w - 1, Math.max(0, Math.floor(x))), Math.min(map.d - 1, Math.max(0, Math.floor(z))))]
  const bushes = [0, 1, 2, 3].map((i) => new Cards(paint.teaBush(300 + i)))
  const plumes = [0, 1, 2].map((i) => new Cards(paint.silvergrass(480 + i)))
  const greens = new Cards(paint.fern(77))

  builds.forEach((b, i) => {
    const [x, z] = b.at
    const [w, d] = b.size
    const y = ground(x, z)
    const rng = createRng(seed * 97 + i)
    if (b.kind === 'house') {
      const g = fuse(house(M, { w, d, h: EAVES, bays: b.bays ?? 'wdw', seed: seed + i, rise: 1.75 }))
      g.position.set(x + w / 2, y, z + d)
      seeThrough.house(g)
      if (b.lit && night) lightWindow(g, b, lamps, beacons)
      object.add(g)
    } else if (b.kind === 'bamboo') {
      const spots = []
      for (let cz = z; cz < z + d; cz++) for (let cx = x; cx < x + w; cx++) if (rng() < 0.62) spots.push({ x: cx + rng(), y, z: cz + rng(), h: 10 + rng() * 4 })
      object.add(bambooClump(M, spots, seed + i, 0.62, 0.34))
    } else if (b.kind === 'camphor') {
      const g = camphorTree(M, seed)
      g.position.set(x + w / 2, y, z + d / 2)
      object.add(g)
    } else if (b.kind === 'tea' || b.kind === 'sprouts') {
      const small = b.kind === 'sprouts'
      for (let cz = z + 0.5; cz < z + d; cz += small ? 1 : 0.75) for (let cx = x + 0.45; cx < x + w; cx += small ? 0.8 : 0.95) {
        bushes[Math.floor(rng() * 4)].add(cx + (rng() - 0.5) * 0.3, y - 0.06, cz + (rng() - 0.5) * 0.16, { scale: (small ? 0.42 : 1) * (0.85 + rng() * 0.3), normal: [-0.15, 0.85, 0.5], tint: 0.82 + rng() * 0.26, flip: rng() > 0.5 })
      }
    } else if (b.kind === 'reeds' || b.kind === 'scrub') {
      const low = b.kind === 'scrub'
      for (let cz = z; cz < z + d; cz++) for (let cx = x; cx < x + w; cx++) if (rng() < 0.75) plumes[Math.floor(rng() * 3)].add(cx + rng(), y - 0.1, cz + rng(), { scale: (low ? 0.4 : 0.75) * (0.8 + rng() * 0.4), normal: [-0.1, 0.8, 0.55], tint: 0.78 + rng() * 0.25, flip: rng() > 0.5 })
    } else {
      const g = fuse(FURNITURE[b.kind]!(M, b, i))
      g.position.set(x, y, z)
      if (TALL.has(b.kind)) seeThrough.house(g)
      object.add(g)
      if (b.kind === 'garden') for (let cz = 0; cz < d; cz++) for (let cx = 0; cx < w; cx += 0.7) greens.add(x + cx + 0.3, y + 0.1, z + cz + 0.55, { scale: 0.55, tint: 0.95 })
    }
  })
  object.add(...skirt(M, map), ...plumes.map((c) => c.build()))
  seeThrough.apply(object)
  // 踩得過去的矮東西不會擋人
  object.add(...[...bushes, greens].map((c) => c.build()), ...undergrowth(map))
  // 沒用到的立牌是空的，畫了會有警告
  for (const o of [...object.children]) if (o instanceof THREE.Mesh && !o.geometry.attributes.position.count) object.remove(o)
  return { object, materials: M, lamps, beacons, seeThrough }
}

/** 一扇窗裡點著燈。全村都睡了，只有這一盞，遠遠看就是一個點。 */
function lightWindow(g: THREE.Group, b: Build, lamps: Scenery['lamps'], beacons: THREE.Object3D[]): void {
  const [w, d] = b.size
  const all = b.bays ?? 'wdw'
  const only = all.lastIndexOf('w')
  const bays = [...all].map((bay, i) => (bay === 'w' && i !== only ? 'p' : bay)).join('')
  const map = toTexture(paint.facadeGlow(w, EAVES, bays))
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, EAVES), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))
  pane.position.set(0, EAVES / 2, 0.03)
  g.add(pane)
  beacons.push(pane)
  ;[...bays].forEach((bay, i) => {
    if (bay !== 'w') return
    const x = -w / 2 + ((i + 0.5) * w) / bays.length
    const y = EAVES - (18 + 11) / PPU
    const glow = halo(4.6, 0.5)
    glow.position.set(x, y, 0.5)
    g.add(glow)
    beacons.push(glow)
    lamps.push({ pos: new THREE.Vector3(b.at[0] + w / 2 + x, g.position.y + y - 0.2, b.at[1] + d + 1), color: '#ffb35a', power: 9 })
  })
}

/** 地圖外圍再種一圈竹子，看不到盡頭；南邊留空，不擋鏡頭。 */
function skirt(M: Mats, map: GameMap): THREE.Object3D[] {
  const rng = createRng(map.recipe.seed + 5)
  const spots: { x: number; y: number; z: number; h: number }[] = []
  for (let z = -8; z < map.d - 6; z++) for (let x = -7; x < map.w + 7; x++) {
    if (map.inside(x, z) || rng() > (z < 0 ? 0.3 : 0.24)) continue
    const i = map.idx(Math.min(map.w - 1, Math.max(0, x)), Math.max(0, z))
    if (map.terrain[i] === 'water') continue
    spots.push({ x: x + rng(), y: map.height[i], z: z + rng(), h: 9.5 + rng() * 4 })
  }
  // 分成幾段，看不到的那幾段才不用畫
  const parts = new Map<number, typeof spots>()
  for (const s of spots) { const k = Math.floor(s.x / 16); parts.set(k, [...(parts.get(k) ?? []), s]) }
  return [...parts].map(([k, list]) => bambooClump(M, list, 40 + k, 0.5, 0.34))
}

/** 草地上的草葉、野菊、蕨；路上只有零星幾根。都可以踩過去。 */
function undergrowth(map: GameMap): THREE.Mesh[] {
  const { seed } = map.recipe
  const tufts = [0, 1, 2].map((i) => new Cards(paint.grassTuft(500 + i)))
  const flowers = new Cards(paint.daisies(520))
  const ferns = [0, 1].map((i) => new Cards(paint.fern(510 + i)))
  const rng = createRng(seed + 9)
  const normal: V3 = [-0.1, 0.9, 0.4]
  for (let z = -6; z < map.d + 9; z++) for (let x = -8; x < map.w + 8; x++) {
    const i = map.idx(Math.min(map.w - 1, Math.max(0, x)), Math.min(map.d - 1, Math.max(0, z)))
    const inside = map.inside(x, z)
    const t = map.terrain[i]
    if (inside && map.solid[i]) continue
    if (t !== 'grass' && !(t === 'path' && rng() < 0.12)) continue
    const thick = noise2(x / 4 + 20, z / 4 + 20, seed)
    for (let k = 0; k < (t === 'path' ? 1 : 3); k++) {
      if (rng() > thick * 0.95) continue
      const at: V3 = [x + rng(), map.height[i] - 0.04, z + rng()]
      const o = { normal, tint: 0.84 + rng() * 0.22, flip: rng() > 0.5 }
      const roll = rng()
      if (roll > 0.95) flowers.add(...at, o)
      else if (roll > 0.9 && thick > 0.6) ferns[Math.floor(rng() * 2)].add(...at, o)
      else tufts[Math.floor(rng() * 3)].add(...at, { ...o, scale: 0.75 + rng() * 0.4 })
    }
  }
  return [...tufts, flowers, ...ferns].map((c) => c.build(false))
}

import * as THREE from 'three'
import type { PropKind } from '../content/maps/index.ts'
import { createRng } from '../core/index.ts'
import { makeCanvas, PPU, toTexture } from './pixel.ts'
import { type GroundKey, TILE_SPAN } from './textures.ts'
import type { SeasonTheme } from './theme.ts'

export interface StructureKit {
  theme: SeasonTheme
  ground: Record<GroundKey, THREE.Material>
  /** 需要逐幀更新的動畫，如風車。 */
  tickers: ((time: number) => void)[]
  /** 建物需要的點光源位置，由場景挑選最近的幾盞點亮。 */
  lamps: { pos: THREE.Vector3; color: string; power: number }[]
}

/** 貼圖依世界尺寸鋪設，維持統一像素密度。 */
function box(w: number, h: number, d: number, mat: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0): THREE.Mesh {
  const g = new THREE.BoxGeometry(w, h, d)
  const uv = g.attributes.uv
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]
  for (let f = 0; f < 6; f++) for (let i = f * 4; i < f * 4 + 4; i++) uv.setXY(i, (uv.getX(i) * dims[f][0]) / TILE_SPAN, (uv.getY(i) * dims[f][1]) / TILE_SPAN)
  const m = new THREE.Mesh(g, mat)
  m.position.set(x, y + h / 2, z)
  m.castShadow = m.receiveShadow = true
  return m
}

function flat(color: string, emissive = 0): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({ color, emissive: emissive ? color : '#000000', emissiveIntensity: emissive })
}

/** 正面貼圖要逐面對應 0..1，不走世界鋪設。 */
function facade(theme: SeasonTheme, w: number, h: number): THREE.MeshLambertMaterial {
  const W = Math.round(w * PPU)
  const H = Math.round(h * PPU)
  const [c, ctx] = makeCanvas(W, H)
  const [e, ectx] = makeCanvas(W, H)
  const { plaster, wood } = theme.ramps
  const rng = createRng(9)
  const fill = (x: number, y: number, fw: number, fh: number, color: string) => { ctx.fillStyle = color; ctx.fillRect(x, y, fw, fh) }
  ectx.fillStyle = '#000'
  ectx.fillRect(0, 0, W, H)
  fill(0, 0, W, H, plaster[3])
  for (let i = 0; i < 160; i++) fill(Math.floor(rng() * W), Math.floor(rng() * H), 3, 1, plaster[2])
  fill(0, H - 7, W, 7, theme.ramps.stone[2])
  for (let x = 0; x < W; x += 9) fill(x, H - 7, 1, 7, theme.ramps.stone[0])
  for (const x of [0, W - 5]) { fill(x, 0, 5, H, wood[1]); fill(x + 1, 0, 1, H, wood[3]) }
  fill(0, 0, W, 4, wood[1])
  fill(0, 1, W, 1, wood[3])
  const dx = Math.floor(W / 2) - 8
  fill(dx - 2, H - 32, 20, 32, wood[0])
  fill(dx, H - 30, 16, 30, wood[2])
  for (let x = 4; x < 16; x += 4) fill(dx + x, H - 30, 1, 30, wood[1])
  fill(dx + 12, H - 15, 2, 2, '#f0c860')
  for (const wx of [13, W - 29]) {
    fill(wx - 2, 11, 20, 18, wood[0])
    fill(wx, 13, 16, 14, theme.lamps ? '#ffcf7a' : '#7fb2cc')
    if (!theme.lamps) fill(wx + 1, 14, 5, 5, '#bfe0ec')
    ectx.fillStyle = '#ffb65a'
    ectx.fillRect(wx, 13, 16, 14)
    for (const ct of [ctx, ectx]) { ct.fillStyle = ct === ctx ? wood[1] : '#000'; ct.fillRect(wx + 7, 13, 2, 14); ct.fillRect(wx, 19, 16, 2) }
  }
  return new THREE.MeshLambertMaterial({ map: toTexture(c), emissiveMap: toTexture(e), emissive: '#ffffff', emissiveIntensity: theme.lamps * 1.5 })
}

function gableRoof(w: number, h: number, d: number, mat: THREE.Material): THREE.Mesh {
  const shape = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, h)])
  const g = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false })
  g.translate(0, 0, -w / 2)
  g.rotateY(Math.PI / 2)
  // 屋面 UV：u 沿屋脊、v 沿高度
  const p = g.attributes.position
  const uv = g.attributes.uv
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / TILE_SPAN, (p.getY(i) * 1.3) / TILE_SPAN)
  const m = new THREE.Mesh(g, mat)
  m.castShadow = m.receiveShadow = true
  return m
}

function house(kit: StructureKit): THREE.Group {
  const g = new THREE.Group()
  const { plaster, wood, roof, stone } = kit.ground
  const front = facade(kit.theme, 3.6, 1.9)
  const body = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.9, 2.5), [plaster, plaster, plaster, plaster, front, plaster])
  body.position.set(2, 0.95, 1.5)
  body.castShadow = body.receiveShadow = true
  const top = gableRoof(4.2, 1.5, 3.3, roof)
  top.position.set(2, 1.85, 1.5)
  g.add(body, top, box(4.3, 0.12, 0.14, wood, 2, 1.8, 3.15), box(0.5, 1, 0.5, stone, 3.1, 2.5, 0.9))
  if (kit.theme.lamps) kit.lamps.push({ pos: new THREE.Vector3(2, 1, 3.6), color: '#ffb060', power: 3.5 })
  return g
}

function torii(): THREE.Group {
  const g = new THREE.Group()
  const red = flat('#d2402c')
  const dark = flat('#3a2a2c')
  for (const x of [-1.5, 2.5]) g.add(box(0.34, 3, 0.34, red, x, 0, 0.5), box(0.5, 0.3, 0.5, dark, x, 0, 0.5))
  g.add(box(4.7, 0.24, 0.26, red, 0.5, 2.3, 0.5), box(5.5, 0.28, 0.4, red, 0.5, 2.95, 0.5), box(5.8, 0.16, 0.54, dark, 0.5, 3.22, 0.5), box(0.4, 0.5, 0.2, dark, 0.5, 2.5, 0.5))
  // 注連繩紙垂
  for (const x of [-0.7, 0.1, 0.9, 1.7]) g.add(box(0.14, 0.4, 0.04, flat('#fffaf0'), x, 1.92, 0.62))
  return g
}

function cylinder(r0: number, r1: number, h: number, mat: THREE.Material, y: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, 12), mat)
  m.position.set(1.5, y + h / 2, 1.5)
  m.castShadow = m.receiveShadow = true
  return m
}

function lighthouse(kit: StructureKit): THREE.Group {
  const g = new THREE.Group()
  const white = flat('#f6f2e8')
  const red = flat('#d64a38')
  for (let i = 0; i < 5; i++) g.add(cylinder(1.2 - i * 0.1, 1.1 - i * 0.1, 0.95, i % 2 ? red : white, 0.3 + i * 0.95))
  g.add(cylinder(1.45, 1.4, 0.3, kit.ground.stone, 0), cylinder(1, 1, 0.14, flat('#4a4f5c'), 5.05), cylinder(0.5, 0.5, 0.7, flat('#ffe9a0', 1.6), 5.19), cylinder(0.8, 0.05, 0.6, red, 5.89))
  g.add(box(0.6, 1.1, 0.2, kit.ground.wood, 1.5, 0.3, 2.62))
  return g
}

function windmill(kit: StructureKit): THREE.Group {
  const g = new THREE.Group()
  const { plaster, stone, wood, roof } = kit.ground
  g.add(cylinder(1.4, 1.3, 0.6, stone, 0), cylinder(1.25, 0.85, 3.2, plaster, 0.6), cylinder(1.05, 0.05, 1.1, roof, 3.8), box(0.6, 1.1, 0.2, wood, 1.5, 0.1, 2.75))
  const blades = new THREE.Group()
  const cloth = flat('#f4e6c8')
  cloth.side = THREE.DoubleSide
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group()
    arm.add(box(0.12, 2.3, 0.1, wood), box(0.55, 1.7, 0.03, cloth, 0.3, 0.5, 0))
    arm.rotation.z = (i * Math.PI) / 2
    blades.add(arm)
  }
  blades.position.set(1.5, 3.6, 2.75)
  g.add(blades)
  kit.tickers.push((t) => { blades.rotation.z = -t * 0.6 })
  return g
}

function crystal(kit: StructureKit): THREE.Group {
  const g = new THREE.Group()
  const mat = new THREE.MeshLambertMaterial({ color: '#8fe0ff', emissive: '#4fb8ff', emissiveIntensity: 1.1, flatShading: true })
  for (const [x, z, h, r, tilt] of [[0.5, 0.5, 2.2, 0.32, 0], [0.15, 0.6, 1.3, 0.2, 0.3], [0.85, 0.6, 1.5, 0.22, -0.28], [0.6, 0.85, 0.8, 0.16, -0.1]]) {
    const geo = new THREE.OctahedronGeometry(1)
    geo.scale(r, h / 2, r)
    const m = new THREE.Mesh(geo, mat)
    m.position.set(x, h * 0.42, z)
    m.rotation.z = tilt
    m.castShadow = true
    g.add(m)
  }
  kit.lamps.push({ pos: new THREE.Vector3(0.5, 1.4, 1), color: '#6cc8ff', power: 11 })
  kit.tickers.push((t) => { mat.emissiveIntensity = 1.05 + Math.sin(t * 1.6) * 0.25 })
  return g
}

function lantern(kit: StructureKit): THREE.Group {
  const g = new THREE.Group()
  const { stone, wood } = kit.ground
  const lit = kit.theme.lamps
  g.add(box(0.5, 0.16, 0.5, stone, 0.5, 0, 0.5), box(0.14, 1.1, 0.14, wood, 0.5, 0.16, 0.5), box(0.36, 0.4, 0.36, flat(lit ? '#ffc070' : '#f3e6c6', lit * 1.7), 0.5, 1.26, 0.5), box(0.56, 0.12, 0.56, wood, 0.5, 1.66, 0.5))
  if (lit) kit.lamps.push({ pos: new THREE.Vector3(0.5, 1.5, 0.95), color: '#ffa850', power: 7 })
  return g
}

export const STRUCTURES: Partial<Record<PropKind, (kit: StructureKit) => THREE.Group>> = { house, torii, lighthouse, windmill, crystal, lantern }

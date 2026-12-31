import * as THREE from 'three'
import { createRng, noise2 } from '../core/index.ts'
import { makeCanvas, PPU, toTexture } from './pixel.ts'
import type { Ramp, SeasonTheme } from './theme.ts'
import { bankTile, slabTile } from './town/paint.ts'

/** 地面貼圖覆蓋 4x4 格後重複。 */
export const TILE_SPAN = 4
const S = PPU * TILE_SPAN

type Ctx = CanvasRenderingContext2D

function base(ctx: Ctx, ramp: Ramp, seed: number, lo: number, hi: number): void {
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const n = noise2(x / 12, y / 12, seed, 8) * 0.55 + noise2(x / 4, y / 4, seed + 1, 24) * 0.3 + noise2(x, y, seed + 2, S) * 0.15
      ctx.fillStyle = ramp[Math.round(lo + (hi - lo) * Math.min(1, Math.max(0, (n - 0.25) * 2)))]
      ctx.fillRect(x, y, 1, 1)
    }
  }
}

function px(ctx: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color
  for (const ox of [0, -S]) for (const oy of [0, -S]) ctx.fillRect(x + ox, y + oy, w, h)
}

function grass(ctx: Ctx, r: Ramp, seed: number, snowy: boolean): void {
  base(ctx, r, seed, snowy ? 2 : 1, 3)
  const rng = createRng(seed)
  for (let i = 0; i < (snowy ? 70 : 260); i++) {
    const x = Math.floor(rng() * S)
    const y = Math.floor(rng() * S)
    if (snowy) {
      px(ctx, x, y, 1, 1, r[4])
      if (i % 3 === 0) px(ctx, x + 1, y + 1, 3, 1, r[1])
    } else {
      px(ctx, x, y + 1, 1, 2, r[0])
      px(ctx, x + 1, y, 1, 2, i % 2 ? r[4] : r[3])
    }
  }
}

function speckled(ctx: Ctx, r: Ramp, seed: number, stones: number): void {
  base(ctx, r, seed, 1, 3)
  const rng = createRng(seed)
  for (let i = 0; i < stones; i++) {
    const x = Math.floor(rng() * S)
    const y = Math.floor(rng() * S)
    const w = 1 + Math.floor(rng() * 3)
    px(ctx, x, y + 1, w + 1, 1, r[0])
    px(ctx, x, y, w, 1, r[4])
  }
}

function soil(ctx: Ctx, r: Ramp, seed: number): void {
  base(ctx, r, seed, 1, 3)
  for (let y = 0; y < S; y += 8) {
    for (let x = 0; x < S; x++) {
      const o = Math.round(noise2(x / 6, y, seed, 16))
      px(ctx, x, y + o, 1, 2, r[0])
      px(ctx, x, y + o + 3, 1, 1, r[4])
    }
  }
}

/** 磚石：brickH 為磚高，立面與石板路共用。 */
function bricks(ctx: Ctx, r: Ramp, seed: number, brickH: number, minW: number, maxW: number): void {
  const rng = createRng(seed)
  for (let y = 0; y < S; y += brickH) {
    let x = Math.floor(rng() * maxW)
    const end = x + S
    while (x < end) {
      let w = minW + Math.floor(rng() * (maxW - minW))
      if (end - (x + w) < minW) w = end - x
      const tone = 1 + Math.floor(rng() * 3)
      for (let j = 0; j < brickH; j++) {
        for (let i = 0; i < w; i++) {
          let t = tone + (rng() > 0.86 ? 1 : 0) - (rng() > 0.86 ? 1 : 0)
          if (j === 0) t = tone + 1
          if (j === brickH - 1 || i === w - 1) t = 0
          px(ctx, (x + i) % S, y + j, 1, 1, r[Math.min(4, Math.max(0, t))])
        }
      }
      x += w
    }
  }
}

function water(ctx: Ctx, r: Ramp, seed: number): void {
  base(ctx, r, seed, 1, 2)
  const rng = createRng(seed)
  for (let i = 0; i < 60; i++) {
    const x = Math.floor(rng() * S)
    const y = Math.floor(rng() * S)
    const w = 3 + Math.floor(rng() * 8)
    px(ctx, x, y, w, 1, r[3])
    if (i % 3 === 0) px(ctx, x + 2, y - 1, Math.max(1, w - 4), 1, r[4])
  }
}

function ice(ctx: Ctx, r: Ramp, seed: number): void {
  base(ctx, r, seed, 1, 3)
  const rng = createRng(seed)
  for (let i = 0; i < 9; i++) {
    let x = Math.floor(rng() * S)
    let y = Math.floor(rng() * S)
    const dx = rng() > 0.5 ? 1 : -1
    for (let j = 0; j < 26; j++) {
      px(ctx, ((x % S) + S) % S, y % S, 1, 1, r[4])
      if (rng() > 0.35) x += dx
      if (rng() > 0.45) y++
    }
  }
}

function planks(ctx: Ctx, r: Ramp, seed: number): void {
  const rng = createRng(seed)
  for (let y = 0; y < S; y += 6) {
    const tone = 2 + Math.floor(rng() * 2)
    for (let x = 0; x < S; x++) {
      for (let j = 0; j < 6; j++) px(ctx, x, y + j, 1, 1, r[j === 5 ? 0 : j === 0 ? Math.min(4, tone + 1) : noise2(x / 9, y + j, seed) > 0.7 ? tone - 1 : tone])
    }
  }
}

/** 地被邊緣鬚邊：上緣實心、往下參差，懸崖頂與草／路交界共用。 */
function fringe(r: Ramp, seed: number, tones: [number, number]): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(S, 12)
  for (let x = 0; x < S; x++) {
    const len = 3 + Math.floor(noise2(x / 3, 0, seed, 32) * 6 + noise2(x, 5, seed, S) * 3)
    for (let y = 0; y < len; y++) {
      ctx.fillStyle = r[y >= len - 1 ? tones[0] : noise2(x / 2, y / 2, seed + 3) > 0.6 ? Math.min(4, tones[1] + 1) : tones[1]]
      ctx.fillRect(x, y, 1, 1)
    }
  }
  return canvas
}

export type GroundKey = 'grass' | 'path' | 'soil' | 'sand' | 'stone' | 'water' | 'ice' | 'wood' | 'cliff' | 'roof' | 'plaster' | 'fringe' | 'foam'

/** town 是城鎮的地面：石板路與夾石的土坎；四季用原本的泥路與磚。 */
export function createGroundTextures(theme: SeasonTheme, snowy: boolean, town: boolean): Record<GroundKey, THREE.Texture> {
  const R = theme.ramps
  const tile = (paint: (ctx: Ctx) => void) => {
    const [canvas, ctx] = makeCanvas(S, S)
    paint(ctx)
    return toTexture(canvas, true)
  }
  const strip = (canvas: HTMLCanvasElement) => {
    const tex = toTexture(canvas, true)
    tex.wrapT = THREE.ClampToEdgeWrapping // 垂直方向環繞會在邊緣冒出細線
    tex.generateMipmaps = false
    tex.minFilter = tex.magFilter // 細條貼圖做 mipmap 會讓 alpha 消失
    return tex
  }
  return {
    grass: tile((c) => grass(c, R.grass, 11, snowy)),
    path: town ? toTexture(slabTile(), true) : tile((c) => speckled(c, R.path, 22, 90)),
    // 踩實的泥地，不是耕過的田
    soil: tile((c) => (town ? speckled(c, R.soil, 23, 46) : soil(c, R.soil, 33))),
    sand: tile((c) => speckled(c, R.sand, 44, 40)),
    stone: tile((c) => bricks(c, R.stone, 55, 12, 10, 20)),
    water: tile((c) => water(c, R.water, 66)),
    ice: tile((c) => ice(c, R.ice, 77)),
    wood: tile((c) => planks(c, R.wood, 88)),
    cliff: town ? toTexture(bankTile(), true) : tile((c) => bricks(c, R.cliff, 99, 8, 7, 18)),
    roof: tile((c) => bricks(c, R.roof, 111, 6, 5, 7)),
    plaster: tile((c) => base(c, R.plaster, 122, 2, 3)),
    fringe: strip(fringe(R.grass, 133, [1, 2])),
    foam: strip(fringe(town ? [R.water[3], R.water[2], R.water[3], R.water[3], R.water[4]] : ['#ffffff', '#d9f3f7', '#ffffff', '#ffffff', '#ffffff'], 144, [1, 2])),
  }
}

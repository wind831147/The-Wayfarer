import type { PropKind } from '../content/maps/index.ts'
import { createRng, hash2, noise2 } from '../core/index.ts'
import { makeCanvas } from './pixel.ts'
import type { Ramp, SeasonTheme } from './theme.ts'

type Ctx = CanvasRenderingContext2D
interface Blob { x: number; y: number; r: number }

const OUTLINE = 0.28

function dot(ctx: Ctx, x: number, y: number, color: string, w = 1, h = 1): void {
  ctx.fillStyle = color
  ctx.fillRect(Math.round(x), Math.round(y), w, h)
}

/** 以多顆球體組成葉叢：左上受光、五階色、邊緣破碎。 */
function foliage(ctx: Ctx, blobs: Blob[], ramp: Ramp, seed: number, rough = 1): void {
  const { width, height } = ctx.canvas
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let top = -Infinity
      let shade = 0
      for (const b of blobs) {
        const dx = (x - b.x) / b.r
        const dy = (y - b.y) / b.r
        const wob = 1 + (noise2(x / 3, y / 3, seed) - 0.5) * 0.35 * rough
        const d2 = (dx * dx + dy * dy) * wob
        if (d2 > 1) continue
        const z = Math.sqrt(1 - d2)
        const depth = z * b.r + b.y * 0.35
        if (depth <= top) continue
        top = depth
        shade = -dx * 0.42 - dy * 0.62 + z * 0.42
      }
      if (top === -Infinity) continue
      const leaf = (noise2(x / 2, y / 2, seed + 5) - 0.5) * 0.7 + (hash2(x, y, seed) - 0.5) * 0.22
      const t = shade + leaf * rough
      dot(ctx, x, y, ramp[t < -0.12 ? 0 : t < 0.2 ? 1 : t < 0.5 ? 2 : t < 0.82 ? 3 : 4])
    }
  }
}

function trunk(ctx: Ctx, cx: number, top: number, bottom: number, w: number, r: Ramp): void {
  for (let y = top; y < bottom; y++) {
    const flare = Math.max(0, y - bottom + 5) * 0.5
    const half = w / 2 + flare
    for (let x = -Math.ceil(half); x < half; x++) {
      const t = x / half
      dot(ctx, cx + x, y, r[t < -0.4 ? 3 : t < 0.2 ? 2 : t < 0.65 ? 1 : 0])
      if (hash2(x, Math.floor(y / 3), 7) > 0.8) dot(ctx, cx + x, y, r[0])
    }
  }
}

function tree(t: SeasonTheme, v: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(84, 96)
  const rng = createRng(500 + v)
  trunk(ctx, 42, 52, 95, 8, t.ramps.wood)
  for (let i = 0; i < 16; i++) { dot(ctx, 42 - i, 62 - i, t.ramps.wood[1], 3, 3); dot(ctx, 42 + i, 64 - i, t.ramps.wood[0], 3, 3) }
  const blobs: Blob[] = [{ x: 42, y: 36, r: 25 }]
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rng() * 0.5
    blobs.push({ x: 42 + Math.cos(a) * 24, y: 37 + Math.sin(a) * 19, r: 11 + rng() * 6 })
  }
  for (let i = 0; i < 4; i++) blobs.push({ x: 24 + rng() * 36, y: 24 + rng() * 26, r: 9 + rng() * 5 })
  foliage(ctx, blobs, t.leaves[v % t.leaves.length], 40 + v)
  return c
}

function pine(t: SeasonTheme, v: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(60, 104)
  trunk(ctx, 30, 84, 103, 7, t.ramps.wood)
  // 由下往上疊，上層蓋住下層
  for (let layer = 5; layer >= 0; layer--) {
    const top = 2 + layer * 13
    const h = 25
    for (let y = 0; y < h; y++) {
      const half = (y / h) * (9 + layer * 3.6) + 1
      const jag = (hash2(y, layer, v) - 0.5) * 3
      for (let x = -Math.floor(half + jag); x <= half - jag; x++) {
        const droop = Math.abs(x) * 0.18
        const u = x / (half + 1)
        const n = noise2((x + 40) / 2.5, (y + layer * 30) / 2, v + 3)
        const lit = 0.62 - u * 0.35 - (y / h) * 0.55 + (n - 0.5) * 0.7
        const tone = y > h - 3 ? 0 : lit > 0.75 ? 4 : lit > 0.52 ? 3 : lit > 0.25 ? 2 : lit > 0.02 ? 1 : 0
        dot(ctx, 30 + x, top + y + droop, t.pine[tone], 1, 2)
      }
    }
  }
  return c
}

function palm(t: SeasonTheme, v: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(84, 96)
  const lean = v % 2 ? 1 : -1
  let tipX = 42
  for (let y = 95; y > 30; y--) {
    const k = (95 - y) / 65
    tipX = 42 + lean * k * k * 12
    for (let x = -3; x < 3; x++) dot(ctx, tipX + x, y, t.ramps.wood[y % 5 === 0 ? 1 : x < -1 ? 4 : x < 1 ? 3 : 2])
  }
  for (let f = 0; f < 9; f++) {
    const a = Math.PI + (f / 8) * Math.PI
    const len = 30 + hash2(f, v) * 6
    for (let i = 0; i < len; i++) {
      const k = i / len
      const x = tipX + Math.cos(a) * i
      const y = 30 + Math.sin(a) * i * 0.6 + k * k * 26
      const w = Math.sin(Math.min(1, k * 1.15) * Math.PI) * 11
      for (let j = 0; j < w; j++) if ((i + j) % 4 !== 3) dot(ctx, x, y + j, t.leaves[0][j < 1 ? 4 : j < 4 ? 3 : j < 8 ? 2 : 1])
    }
  }
  foliage(ctx, [{ x: tipX - 2, y: 36, r: 3 }, { x: tipX + 3, y: 37, r: 3 }], t.ramps.wood, 3, 0.2)
  return c
}

function bush(t: SeasonTheme, v: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(34, 26)
  foliage(ctx, [{ x: 11, y: 17, r: 9 }, { x: 23, y: 17, r: 9 }, { x: 17, y: 11, r: 10 }, { x: 17, y: 20, r: 8 }], t.bush, 60 + v)
  return c
}

function rock(t: SeasonTheme, v: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(30, 22)
  foliage(ctx, [{ x: 12, y: 13, r: 10 }, { x: 21, y: 16, r: 7 }, { x: 8, y: 17, r: 6 }], t.ramps.stone, 80 + v, 0.35)
  return c
}

function tuft(t: SeasonTheme, v: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(18, 12)
  const rng = createRng(90 + v)
  for (let i = 0; i < 11; i++) {
    const x = 3 + rng() * 12
    const h = 4 + rng() * 7
    const lean = (rng() - 0.5) * 5
    for (let y = 0; y < h; y++) dot(ctx, x + lean * (y / h) ** 2, 11 - y, t.ramps.grass[y < 2 ? 0 : y > h - 2 ? 4 : 2])
  }
  return c
}

function flower(t: SeasonTheme, v: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(20, 14)
  const rng = createRng(120 + v)
  const color = t.flowers[v % t.flowers.length]
  for (let i = 0; i < 5; i++) {
    const x = 3 + i * 3 + Math.floor(rng() * 2)
    const h = 4 + Math.floor(rng() * 6)
    dot(ctx, x, 14 - h, t.bush[1], 1, h)
    dot(ctx, x - 1, 13 - h, color, 3, 1)
    dot(ctx, x, 12 - h, color, 1, 3)
    dot(ctx, x, 13 - h, '#ffe9a0')
  }
  return c
}

function sunflower(t: SeasonTheme, v: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(26, 42)
  const y0 = 11 + (v % 3)
  for (let y = y0; y < 42; y++) dot(ctx, 12, y, t.bush[y % 6 ? 1 : 3], 2, 1)
  for (const [x, y, d] of [[6, 26, 1], [14, 31, 1], [5, 35, 1]]) { dot(ctx, x, y, t.bush[2], 7, 3 * d); dot(ctx, x + 1, y, t.bush[4], 5, 1) }
  for (let a = 0; a < 16; a++) {
    const r = a % 2 ? 9 : 7.5
    for (let k = 4; k < r; k += 0.5) dot(ctx, 12 + Math.cos((a * Math.PI) / 8) * k, y0 + Math.sin((a * Math.PI) / 8) * k, a % 2 ? '#ffd02e' : '#f0a418', 2, 2)
  }
  foliage(ctx, [{ x: 12.5, y: y0 + 0.5, r: 5 }], ['#3a2012', '#54301a', '#6d4122', '#80502c', '#99653a'], v, 0.4)
  return c
}

function pumpkin(t: SeasonTheme, v: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(24, 20)
  foliage(ctx, [{ x: 6, y: 12, r: 6 }, { x: 18, y: 12, r: 6 }, { x: 12, y: 12, r: 7 }], ['#8e3a10', '#bd5514', '#e0741c', '#f3952f', '#ffbd58'], 150 + v, 0.15)
  dot(ctx, 11, 2, t.bush[0], 3, 4)
  dot(ctx, 13, 1, t.bush[1], 3, 2)
  return c
}

function mushroom(_t: SeasonTheme, v: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(14, 12)
  for (const [x, y, w] of [[2, 4, 7], [8, 7, 5]]) {
    dot(ctx, x + Math.floor(w / 2) - 1, y + 2, '#f0e2c8', 2, 11 - y - 1)
    dot(ctx, x, y, v % 2 ? '#c8432e' : '#a9713c', w, 3)
    dot(ctx, x + 1, y - 1, v % 2 ? '#e2624a' : '#c98f55', w - 2, 1)
    dot(ctx, x + 2, y, '#fff3df')
  }
  return c
}

/** 替不透明像素外圍加上深色描邊，讓物件從背景中跳出來。 */
function outline(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const { width: w, height: h } = canvas
  const ctx = canvas.getContext('2d')!
  const img = ctx.getImageData(0, 0, w, h)
  const src = img.data.slice()
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && src[(y * w + x) * 4 + 3] > 0
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      if (!solid(x, y) || (solid(x - 1, y) && solid(x + 1, y) && solid(x, y - 1) && solid(x, y + 1))) continue
      for (let k = 0; k < 3; k++) img.data[i + k] = src[i + k] * (1 - OUTLINE)
    }
  }
  ctx.putImageData(img, 0, 0)
  return canvas
}

type Painter = (theme: SeasonTheme, variant: number) => HTMLCanvasElement

/** sway 為樹梢擺動幅度（格）。 */
export const SPRITES: Partial<Record<PropKind, { paint: Painter; variants: number; sway: number }>> = {
  tree: { paint: (t, v) => outline(tree(t, v)), variants: 4, sway: 0.07 },
  pine: { paint: (t, v) => outline(pine(t, v)), variants: 3, sway: 0.04 },
  palm: { paint: (t, v) => outline(palm(t, v)), variants: 2, sway: 0.09 },
  bush: { paint: (t, v) => outline(bush(t, v)), variants: 3, sway: 0.03 },
  rock: { paint: (t, v) => outline(rock(t, v)), variants: 3, sway: 0 },
  tuft: { paint: tuft, variants: 4, sway: 0.07 },
  flower: { paint: flower, variants: 4, sway: 0.05 },
  sunflower: { paint: (t, v) => outline(sunflower(t, v)), variants: 3, sway: 0.06 },
  pumpkin: { paint: (t, v) => outline(pumpkin(t, v)), variants: 2, sway: 0 },
  mushroom: { paint: mushroom, variants: 2, sway: 0 },
}

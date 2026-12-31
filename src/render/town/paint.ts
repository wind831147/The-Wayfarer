import * as THREE from 'three'
import { createRng, hash2, noise2 } from '../../core/index.ts'
import { makeCanvas, PPU } from '../pixel.ts'

/** 霧嶺村的立牌與貼圖，全部用程式畫。畫法與色階照畫風樣張 docs/art-samples/src/world-paint.ts 搬進來。 */

/** 場景色階，由暗到亮。青灰與茶綠為主，刻意不放暖色，暖色留給燈籠。 */
export type Tones = [string, string, string, string, string]
export const W = {
  grass: ['#3a4d40', '#4c634d', '#617a5b', '#7a926c', '#9bab84'],
  earth: ['#4a423b', '#61564b', '#786b5c', '#908270', '#aa9c87'],
  slab: ['#545c60', '#6d7576', '#888f8c', '#a4a9a2', '#c2c5ba'],
  mud: ['#38403c', '#4a524b', '#5d655b', '#737a6d', '#8d9282'],
  tea: ['#1d382b', '#2b5038', '#406e47', '#5f8d56', '#93b471'],
  camphor: ['#1f3529', '#2f4e37', '#466b45', '#688c54', '#a0b872'],
  bambooLeaf: ['#294230', '#3c5f3f', '#577d4f', '#7d9f61', '#b2c686'],
  culm: ['#33482f', '#4b6540', '#678353', '#8aa26b', '#b4c491'],
  tomb: ['#444b50', '#5d6567', '#7a817f', '#999e98', '#bcbeb4'],
  bark: ['#262422', '#3a3632', '#524b44', '#6d6459', '#8d8373'],
  plaster: ['#888e8c', '#abafa9', '#cccdc5', '#e2e1d8', '#f3f1e8'],
  roof: ['#232a31', '#343d45', '#49535b', '#626d73', '#879093'],
  wood: ['#271e1a', '#3b2e27', '#544338', '#70594a', '#907762'],
  water: ['#2c4446', '#40595a', '#5b7873', '#84a097', '#bccbc0'],
  straw: ['#5a4b35', '#7a6848', '#99865f', '#b8a67c', '#d5c79f'],
} satisfies Record<string, Tones>

type Ctx = CanvasRenderingContext2D
const px = (ctx: Ctx, x: number, y: number, c: string, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h) }
const pick = (t: Tones, v: number) => t[Math.min(4, Math.max(0, Math.round(v)))]
const smoothstep = THREE.MathUtils.smoothstep

/** 內縮一圈暗色，讓立牌從背景中分出來；受光側較淺。 */
export function rim(c: HTMLCanvasElement, amount = 0.32): HTMLCanvasElement {
  const ctx = c.getContext('2d')!
  const { width: w, height: h } = c
  const img = ctx.getImageData(0, 0, w, h)
  const src = img.data.slice()
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && src[(y * w + x) * 4 + 3] > 0
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!on(x, y)) continue
    if (+on(x + 1, y) + +on(x - 1, y) + +on(x, y + 1) + +on(x, y - 1) < 2) { img.data[(y * w + x) * 4 + 3] = 0; continue }
    const dark = !on(x + 1, y) || !on(x, y + 1)
    const lit = !on(x - 1, y) || !on(x, y - 1)
    const k = dark ? amount : lit ? amount * 0.3 : 0
    for (let i = 0; i < 3; i++) img.data[(y * w + x) * 4 + i] = src[(y * w + x) * 4 + i] * (1 - k)
  }
  ctx.putImageData(img, 0, 0)
  return c
}

/** 一片葉：小菱形，方向 a，帶一顆亮點。 */
function leaf(ctx: Ctx, x: number, y: number, a: number, len: number, wide: number, t: Tones, tone: number): void {
  for (let i = 0; i < len; i++) {
    const k = i / Math.max(1, len - 1)
    const w = Math.max(1, Math.round(Math.sin((k * 0.86 + 0.1) * Math.PI) * wide))
    for (let j = 0; j < w; j++) px(ctx, x + Math.cos(a) * i - Math.sin(a) * (j - w / 2), y + Math.sin(a) * i + Math.cos(a) * (j - w / 2), pick(t, tone + (j === 0 ? 0.6 : 0) - (k < 0.2 ? 0.6 : 0)))
  }
}

/** 闊葉葉叢：葉片由後往前疊，後面暗、左上亮。 */
export function leafClump(t: Tones, seed: number, w = 46, h = 38): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(w, h)
  const rng = createRng(seed)
  const N = Math.round((w * h) / 14)
  for (let i = 0; i < N; i++) {
    const depth = i / N
    const a = rng() * Math.PI * 2
    const r = Math.sqrt(rng()) * (1 - depth * 0.2)
    const x = w / 2 + Math.cos(a) * r * (w / 2 - 5)
    const y = h / 2 + Math.sin(a) * r * (h / 2 - 5)
    const lit = 0.4 + depth * 2.5 - (x / w - 0.5) * 0.9 - (y / h - 0.5) * 1.7 + (rng() - 0.5) * 0.9
    leaf(ctx, x, y, 0.5 + (rng() - 0.5) * 2.4 + (x < w / 2 ? 1.6 : 0), 4 + rng() * 3, 2.7, t, lit)
  }
  return rim(c, 0.22)
}

/** 竹葉：細長、成組下垂。 */
export function bambooSpray(seed: number, t: Tones = W.bambooLeaf): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(56, 48)
  const rng = createRng(seed)
  for (let g = 0; g < 13; g++) {
    const depth = g / 13
    const gx = 28 + (rng() - 0.5) * 34
    const gy = 8 + rng() * 22
    const n = 4 + Math.floor(rng() * 3)
    for (let i = 0; i < n; i++) {
      const a = Math.PI * (0.16 + (0.68 * (i + rng() * 0.5)) / n)
      const tone = 0.5 + depth * 2.6 - (gx / 56 - 0.5) * 0.8 - (gy / 48 - 0.4) + (rng() - 0.5)
      const len = 8 + rng() * 7
      for (let k = 0; k < len; k++) {
        const q = k / len
        const wide = q > 0.15 && q < 0.6 ? 2 : 1
        px(ctx, gx + Math.cos(a) * k, gy + Math.sin(a) * k + q * q * 3, pick(t, tone + (q < 0.2 ? -0.7 : 0.1)), 1, wide)
      }
    }
  }
  return c
}

/** 茶樹行：矮而圓，頂上是嫩葉。 */
export function teaBush(seed: number, w = 44, h = 24): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(w, h)
  const rng = createRng(seed)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = (x + 0.5 - w / 2) / (w / 2)
    const top = 3 + Math.pow(Math.abs(u), 3.2) * 9 + (noise2(x / 3, 1, seed) - 0.5) * 3.4
    if (y < top || (Math.abs(u) > 0.94 && hash2(x, y, seed) > 0.5)) continue
    const v = (y - top) / (h - top)
    const n = noise2(x / 2.2, y / 1.8, seed + 2)
    const lump = Math.sin((x / w) * Math.PI * 4 + seed) * 0.4
    px(ctx, x, y, pick(W.tea, 3.4 - v * 3.7 + (n - 0.5) * 2.2 + lump - u * 0.5))
  }
  for (let i = 0; i < 30; i++) {
    const x = 3 + rng() * (w - 6)
    const u = (x - w / 2) / (w / 2)
    const y = 2 + Math.pow(Math.abs(u), 3.2) * 9 + rng() * 5
    px(ctx, x, y, W.tea[4])
    px(ctx, x + 1, y - 1, rng() > 0.5 ? '#b4cc8b' : W.tea[4])
    px(ctx, x, y + 1, W.tea[1])
  }
  return rim(c, 0.2)
}

export function grassTuft(seed: number, t: Tones = W.grass, tall = 1): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(26, 20)
  const rng = createRng(seed)
  for (let i = 0; i < 17; i++) {
    const x = 5 + rng() * 16
    const h = (4 + rng() * 9) * tall
    const lean = (x - 13) * 0.4 + (rng() - 0.5) * 4
    const tone = 0.8 + (i / 17) * 2.4
    for (let y = 0; y < h; y++) px(ctx, x + lean * (y / h) ** 2, 19 - y, pick(t, tone + (y / h) * 1.3 - (y < 2 ? 1 : 0)))
  }
  return c
}

/** 芒草：九月初九正是抽穗的時候，灰白的穗子往同一邊倒。 */
export function silvergrass(seed: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(58, 60)
  const rng = createRng(seed)
  for (let i = 0; i < 26; i++) {
    const x = 20 + rng() * 14
    const h = 20 + rng() * 22
    const lean = (x - 25) * 0.9 + (rng() - 0.35) * 14
    const tone = 0.9 + (i / 26) * 2
    for (let y = 0; y < h; y++) { const k = y / h; px(ctx, x + lean * k * k, 59 - y + k ** 4 * 6, pick(W.grass, tone + k * 1.2 - (y < 5 ? 1 : 0))) }
  }
  for (let i = 0; i < 6; i++) {
    const x = 21 + rng() * 12
    const h = 38 + rng() * 14
    const lean = 6 + rng() * 14
    for (let y = 0; y < h; y++) {
      const k = y / h
      const bx = x + lean * k * k
      px(ctx, bx, 59 - y, k < 0.5 ? W.grass[3] : '#a9a684')
      if (k < 0.66) continue
      const q = (k - 0.66) / 0.34
      for (let j = 0; j < 3.4 * Math.sin(Math.min(1, q + 0.2) * Math.PI) + 0.6; j++) px(ctx, bx + j * 0.9 - 0.5, 59 - y + j * 0.8, pick(['#8f8a7a', '#aea995', '#cbc7b3', '#e0ddcd', '#f1efe4'], 3.4 - j * 0.8 + (hash2(y, j, seed) - 0.5) * 1.5))
    }
  }
  return c
}

export function daisies(seed: number): HTMLCanvasElement {
  const c = grassTuft(seed, W.grass, 0.8)
  const ctx = c.getContext('2d')!
  const rng = createRng(seed + 9)
  for (let i = 0; i < 6; i++) {
    const x = 4 + Math.floor(rng() * 18)
    const y = 5 + Math.floor(rng() * 8)
    px(ctx, x, y + 2, W.grass[1], 1, 5)
    px(ctx, x - 1, y, '#dfe3dc', 3, 1)
    px(ctx, x, y - 1, '#f0f1ea', 1, 3)
    px(ctx, x, y, '#d9c67c')
  }
  return c
}

export function fern(seed: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(38, 26)
  const rng = createRng(seed)
  for (let f = 0; f < 8; f++) {
    const a = Math.PI + ((f + 0.5) / 8) * Math.PI
    const len = 13 + rng() * 5
    for (let i = 0; i < len; i++) {
      const k = i / len
      const x = 19 + Math.cos(a) * i * 1.1
      const y = 23 + Math.sin(a) * i * 1.2 + k * k * 11
      const w = Math.max(1, Math.round((1 - k) * 4))
      px(ctx, x, y, pick(W.bambooLeaf, 3 - (f % 2) - k * 0.5), 1, 1)
      if (i % 2) for (let j = 1; j <= w; j++) { px(ctx, x - j * 0.5, y + j, pick(W.bambooLeaf, 2.2 - (f % 2))); px(ctx, x + j * 0.5, y - j * 0.6, pick(W.bambooLeaf, 3.4 - (f % 2))) }
    }
  }
  return c
}

export function rockSprite(seed: number, w = 30, h = 20): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(w, h)
  const rng = createRng(seed)
  // 一大兩小的石塊，下緣埋進土裡
  const lumps = [{ x: w * (0.42 + rng() * 0.12), y: h * 0.62, rx: w * 0.31, ry: h * 0.55 }, { x: w * 0.78, y: h * 0.84, rx: w * 0.17, ry: h * 0.32 }, { x: w * 0.17, y: h * 0.88, rx: w * 0.14, ry: h * 0.26 }]
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let best = -9
    let tone = 0
    for (const b of lumps) {
      const wob = 1 + (noise2(x / 4, y / 4, seed + 2) - 0.5) * 0.36
      const dx = ((x - b.x) / b.rx) * wob
      const dy = ((y - b.y) / b.ry) * wob
      const d = Math.pow(Math.abs(dx), 2.3) + Math.pow(Math.abs(dy), 2.3)
      if (d > 1) continue
      const z = Math.sqrt(1 - d) * b.rx + b.y
      if (z <= best) continue
      best = z
      // 平面切割感：把法線量化成幾個面
      tone = 2 - Math.round(dx * 2 + dy * 0.6) * 0.65 - Math.round(dy * 2) * 0.8
    }
    if (best === -9) continue
    const moss = y < h * 0.55 && noise2(x / 4, y / 3, seed) > 0.6
    px(ctx, x, y, pick(moss ? W.grass : W.tomb, tone + (noise2(x / 2, y / 2, seed + 4) - 0.5) * 1.1))
  }
  return rim(c, 0.3)
}

export function plasterTile(): HTMLCanvasElement {
  const S = 96
  const [c, ctx] = makeCanvas(S, S)
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) px(ctx, x, y, pick(W.plaster, 2.9 + (noise2(x / 12, y / 12, 5, 8) - 0.5) * 1.5 + (noise2(x / 3, y / 3, 6, 32) - 0.5) * 0.7))
  return c
}

function plank(ctx: Ctx, x: number, y: number, w: number, h: number, seed: number, vertical = true, base = 2): void {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const [a, b, n] = vertical ? [i, j, w] : [j, i, h]
    const edge = a === 0 ? 1.1 : a === n - 1 ? -1.3 : 0
    px(ctx, x + i, y + j, pick(W.wood, base + edge + (noise2(a * 1.3 + seed, b / 11, seed) - 0.5) * 1.6))
  }
}

/** 白牆木柱的正面：石腳、水痕、直櫺窗、半掩的門。 */
export function facade(w: number, h: number, bays: string, seed: number): HTMLCanvasElement {
  const pw = Math.round(w * PPU)
  const ph = Math.round(h * PPU)
  const [c, ctx] = makeCanvas(pw, ph)
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
    // 牆腳受潮發青、簷下有陰影、雨痕往下流
    const damp = smoothstep(y + (noise2(x / 5, 3, seed) - 0.5) * 20, ph * 0.55, ph)
    const eave = 1 - smoothstep(y, 4, 15)
    const streak = noise2(x / 1.6, y / 26, seed + 3) > 0.72 ? 0.7 : 0
    px(ctx, x, y, pick(W.plaster, 3.3 - damp * 1.6 - eave * 1.7 - streak + (noise2(x / 9, y / 9, seed) - 0.5) * 1.1))
    if (damp > 0.55 && noise2(x / 3, y / 3, seed + 8) > 0.63) px(ctx, x, y, W.grass[3])
  }
  for (let x = 0; x < pw; ) {
    const bw = 9 + Math.floor(hash2(x, 1, seed) * 8)
    for (let row = 0; row < 2; row++) for (let j = 0; j < 6; j++) for (let i = 0; i < bw; i++) px(ctx, x + i + (row ? 4 : 0), ph - 12 + row * 6 + j, pick(W.tomb, 2 + (hash2(x, row, seed) - 0.5) * 1.6 + (j === 0 ? 1 : 0) - (j === 5 || i === bw - 1 ? 1.6 : 0)))
    x += bw
  }
  const n = bays.length
  const bay = pw / n
  for (let b = 0; b < n; b++) {
    const x0 = Math.round(b * bay)
    const mid = Math.round(x0 + bay / 2)
    if (bays[b] === 'w') {
      const [ww, wh, wy] = [28, 22, 18]
      plank(ctx, mid - ww / 2 - 3, wy - 3, ww + 6, wh + 6, seed + b, false, 1.4)
      px(ctx, mid - ww / 2, wy, '#1a1e22', ww, wh)
      for (let x = 1; x < ww; x += 4) plank(ctx, mid - ww / 2 + x, wy, 2, wh, seed + x, true, 2.4)
      px(ctx, mid - ww / 2, wy + Math.floor(wh / 2), W.wood[1], ww, 2)
      px(ctx, mid - ww / 2 - 5, wy + wh + 3, W.wood[3], ww + 10, 2)
      px(ctx, mid - ww / 2 - 5, wy + wh + 5, W.wood[0], ww + 10, 1)
    } else if (bays[b] === 'd') {
      const [dw, dh] = [32, 47]
      plank(ctx, mid - dw / 2 - 3, ph - dh - 3, dw + 6, dh + 3, seed, false, 1.3)
      px(ctx, mid - dw / 2, ph - dh, '#14171b', dw, dh)
      // 左扇關著、右扇半開，裡面是暗的
      for (let i = 0; i < 3; i++) plank(ctx, mid - dw / 2 + i * 5, ph - dh, 5, dh, seed + i * 3, true, 2.2)
      for (let i = 0; i < 2; i++) plank(ctx, mid + dw / 2 - 9 + i * 5, ph - dh, i ? 4 : 5, dh, seed + 20 + i, true, 1.5)
      for (const y of [8, dh - 10]) px(ctx, mid - dw / 2, ph - dh + y, W.wood[0], 15, 2)
      px(ctx, mid - 4, ph - dh + 24, '#8b8f86', 2, 3)
      plank(ctx, mid - dw / 2 - 5, ph - 5, dw + 10, 5, seed + 4, false, 2.4)
    } else {
      // 橫木分割的素牆
      plank(ctx, x0, 34, Math.round(bay), 4, seed + b, false, 1.8)
    }
  }
  for (let b = 0; b <= n; b++) plank(ctx, Math.min(pw - 7, Math.max(0, Math.round(b * bay) - 3)), 0, 7, ph - (b === 0 || b === n ? 0 : 6), seed + b * 7, true, 1.9)
  plank(ctx, 0, 6, pw, 5, seed + 40, false, 1.7)
  // 門邊柱子上的身高刻痕
  const post = Math.round(bays.indexOf('d') * bay) - 3
  if (post > 0) for (const [y, l] of [[45, 4], [40, 3], [36, 4], [32, 3], [29, 4], [27, 5]]) { px(ctx, post + 1, ph - 6 - y + 6, W.wood[4], l, 1); px(ctx, post + 1, ph - 6 - y + 7, W.wood[0], l, 1) }
  return c
}

/** 對應 facade 的窗：夜裡屋內點燈時的自發光圖。 */
export function facadeGlow(w: number, h: number, bays: string): HTMLCanvasElement {
  const pw = Math.round(w * PPU)
  const ph = Math.round(h * PPU)
  const [c, ctx] = makeCanvas(pw, ph)
  px(ctx, 0, 0, '#000000', pw, ph)
  const bay = pw / bays.length
  ;[...bays].forEach((b, i) => {
    if (b !== 'w') return
    const mid = Math.round(Math.round(i * bay) + bay / 2)
    px(ctx, mid - 14, 18, '#ffb55c', 28, 22)
    px(ctx, mid - 6, 24, '#ffdc96', 12, 14)
    for (let x = 1; x < 28; x += 4) px(ctx, mid - 14 + x, 18, '#5a3414', 2, 22)
    px(ctx, mid - 14, 29, '#5a3414', 28, 2)
  })
  return c
}

export function woodTile(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(96, 96)
  for (let y = 0; y < 96; y += 6) plank(ctx, 0, y, 96, 6, y + 3, false, 2)
  return c
}

/** 直紋木柱。 */
export function postTile(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(96, 96)
  for (let x = 0; x < 96; x += 6) plank(ctx, x, 0, 6, 96, x + 5, true, 2.1)
  return c
}

/** 屋面底瓦：一排排往下疊。 */
export function roofTile(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(96, 96)
  for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) {
    const j = y % 5
    const old = noise2(x / 6, y / 6, 21, 16) > 0.66
    px(ctx, x, y, pick(W.roof, 1.8 + (j === 0 ? 1.1 : j === 4 ? -1.4 : 0) + (hash2(Math.floor(x / 8), Math.floor(y / 5), 4) - 0.5) * 1.4))
    if (old && hash2(x, y, 9) > 0.55) px(ctx, x, y, W.grass[1])
  }
  return c
}

export function ribTile(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(8, 96)
  for (let y = 0; y < 96; y++) for (let x = 0; x < 8; x++) px(ctx, x, y, pick(W.roof, 2.7 + (y % 8 === 0 ? -1.6 : y % 8 === 1 ? 0.8 : 0) + (hash2(x, y, 3) - 0.5) * 0.8))
  return c
}

export function stoneTile(t: Tones, seed: number, mossy = 0.3): HTMLCanvasElement {
  const S = 96
  const [c, ctx] = makeCanvas(S, S)
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const n = noise2(x / 10, y / 10, seed, 0) * 0.6 + noise2(x / 3, y / 3, seed + 1) * 0.4
    const m = noise2(x / 7, y / 7, seed + 7) + (hash2(x, y, seed) - 0.5) * 0.25
    px(ctx, x, y, m > 1 - mossy ? pick(W.grass, 1 + n * 3) : pick(t, 0.7 + n * 3))
  }
  return c
}

/** 墓碑的石面：灰白花崗，雨痕直下，青苔只長在碑頂與碑腳。貼圖涵蓋 4 格，v=0 是地面。 */
export function graveStone(): HTMLCanvasElement {
  const S = 96
  const [c, ctx] = makeCanvas(S, S)
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const up = S - 1 - y
    const rain = (noise2(x / 1.8, y / 22, 7) - 0.5) * 1.5
    const grain = (hash2(x, y, 8) - 0.5) * 0.9 + (noise2(x / 6, y / 6, 9) - 0.5) * 1.2
    const moss = noise2(x / 3.4, y / 3, 10) + (up < 5 ? 0.4 : up > 26 ? 0.12 : -0.14)
    px(ctx, x, y, moss > 0.86 ? pick(W.grass, 2 + grain) : pick(['#525a5e', '#747c7d', '#969d9a', '#b6bab2', '#d2d3c8'], 2.5 + rain + grain - (up < 8 ? 0.8 : 0)))
  }
  return c
}

export function barkTile(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(144, 144)
  for (let y = 0; y < 144; y++) for (let x = 0; x < 144; x++) {
    // 樟樹皮：縱向深裂
    const warp = noise2(x / 9, y / 22, 3) * 9
    const groove = Math.abs(((x + warp) % 9) - 4.5) / 4.5
    const moss = noise2(x / 14, y / 10, 6) > 0.6 && hash2(x, y, 2) > 0.3
    const tone = 3.3 - groove * 3.1 + (noise2(x / 2, y / 6, 4) - 0.5) * 1.6
    px(ctx, x, y, pick(moss ? W.grass : W.bark, moss ? tone - 0.6 : tone))
  }
  return c
}

export function culmTile(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(12, 24)
  for (let y = 0; y < 24; y++) for (let x = 0; x < 12; x++) px(ctx, x, y, y < 2 ? '#c9d2b4' : y === 2 ? W.culm[0] : pick(W.culm, 2.3 + (hash2(x, 0, 2) - 0.5) * 0.8 - (y < 6 ? 0.7 : 0)))
  return c
}

export interface Peak { x: number; y: number; w: number; lean?: number }

/**
 * 一層遠山。頂緣墨色最重，往下以乾筆皴擦淡開，最後化進霧裡。
 * 只有灰階與 alpha，實際墨色由材質決定。
 */
export function inkMountains(w: number, h: number, peaks: Peak[], seed: number, detail: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(w, h)
  const img = ctx.createImageData(w, h)
  const ridge = new Float32Array(w)
  for (let x = 0; x < w; x++) {
    let top = 0
    for (const p of peaks) {
      const d = (x / w - p.x) / p.w
      const side = d < 0 ? 1 + (p.lean ?? 0) : 1 - (p.lean ?? 0)
      const k = Math.max(0, 1 - Math.pow(Math.abs(d) * side, 1.25))
      top = Math.max(top, p.y * k * (0.86 + 0.14 * k))
    }
    const jag = (noise2(x / 23, 0, seed) - 0.5) * 0.075 + (noise2(x / 7, 0, seed + 1) - 0.5) * 0.035 + (noise2(x / 2.4, 0, seed + 2) - 0.5) * 0.012
    ridge[x] = h * (1 - Math.max(0.02, top + jag * Math.min(1, top * 3)))
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = y - ridge[x]
    if (d < 0) continue
    const slope = ridge[Math.min(w - 1, x + 3)] - ridge[Math.max(0, x - 3)]
    const span = Math.max(20, h - ridge[x])
    const v = d / span
    // 皴：沿山勢往下拖的乾筆，背光面（右坡）較重
    const along = x + d * (slope > 0 ? -0.62 : 0.62) + (noise2(x / 30, y / 24, seed + 9) - 0.5) * 16
    const stroke = noise2(along / 3.2, y / 19, seed + 4) * 0.55 + noise2(along / 7.5, y / 34, seed + 5) * 0.45
    const spur = noise2(along / 17, y / 60, seed + 6)
    const shade = slope > 0 ? 0.24 : 0
    const edge = Math.exp(-d / 3.2) * 0.34
    let ink = 0.36 + edge + shade * (1 - v) + (stroke - 0.46) * detail * (1 - v * 0.8) + (spur - 0.5) * 0.5 * (1 - v)
    // 山腳化進霧裡
    const fade = 1 - smoothstep(v, 0.22 + (noise2(x / 40, 2, seed) - 0.5) * 0.3, 0.92)
    ink = Math.min(1, Math.max(0.04, ink)) * fade
    const q = Math.round((ink + (hash2(x, y, 3) - 0.5) * 0.035) * 22) / 22
    const o = (y * w + x) * 4
    img.data[o] = img.data[o + 1] = img.data[o + 2] = 255
    img.data[o + 3] = Math.max(0, Math.min(255, q * 255))
  }
  // 山脊上的松：一點點墨
  ctx.putImageData(img, 0, 0)
  const rng = createRng(seed)
  for (let i = 0; i < w / 16; i++) {
    const x = Math.floor(rng() * w)
    if (h - ridge[x] < h * 0.2) continue
    const s = 3 + rng() * 4
    ctx.fillStyle = `rgba(255,255,255,${0.5 + rng() * 0.3})`
    for (let k = 0; k < 3; k++) ctx.fillRect(Math.round(x - s / 2 + (rng() - 0.5) * 3), Math.round(ridge[x] - s + k * 2), Math.round(s * (0.5 + k * 0.25)), 1)
    ctx.fillRect(x, Math.round(ridge[x] - s), 1, Math.round(s + 1))
  }
  return c
}

/** 可以重複鋪的石板路：不規則石片，縫裡是土與草。貼圖涵蓋 4 格。 */
export function slabTile(): HTMLCanvasElement {
  const S = PPU * 4
  const [c, ctx] = makeCanvas(S, S)
  const [NX, NY] = [5, 7]
  const [CW, CH] = [S / NX, S / NY]
  const wrap = (v: number, n: number) => ((v % n) + n) % n
  const slab = (x: number, y: number) => {
    const [gx, gy] = [Math.floor(x / CW), Math.floor(y / CH)]
    let [a, b, id] = [1e9, 1e9, 0]
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const [kx, ky] = [wrap(gx + i, NX), wrap(gy + j, NY)]
      const sx = (gx + i + 0.5 + (hash2(kx, ky, 1) - 0.5) * 0.7) * CW
      const sy = (gy + j + 0.5 + (hash2(kx, ky, 2) - 0.5) * 0.7) * CH
      const d = Math.hypot((x - sx) * 0.8, (y - sy) * 1.15)
      if (d < a) { b = a; a = d; id = kx * 131 + ky } else if (d < b) b = d
    }
    return { gap: b - a, id }
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const s = slab(x, y)
    const fine = noise2(x / 3, y / 2.4, 3, S / 3)
    const grain = hash2(x, y, 5)
    if (hash2(s.id, 9, 3) > 0.12 && s.gap > 1.9) {
      const north = slab(x, y - 2)
      const south = slab(x, y + 2)
      const bevel = north.id !== s.id || north.gap < 1.9 ? 0.9 : south.id !== s.id || south.gap < 1.9 ? -0.9 : 0
      px(ctx, x, y, noise2(x / 5, y / 4, 12, 19) > 0.88 ? pick(W.grass, 1.5 + fine * 2) : pick(W.slab, 1.9 + hash2(s.id, 4) * 1.3 + bevel + (fine - 0.5) * 0.9))
    } else px(ctx, x, y, s.gap > 1 && hash2(s.id, 9, 3) > 0.12 ? W.earth[0] : pick(grain > 0.72 ? W.grass : W.earth, 0.8 + fine * 2 + (grain - 0.5) * 0.7))
  }
  return c
}

/** 土坎：下層夾石，壓暗的草根。貼圖涵蓋 4 格見方。 */
export function bankTile(): HTMLCanvasElement {
  const S = PPU * 4
  const [c, ctx] = makeCanvas(S, S)
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const n = noise2(x / 6, y / 4, 31, 16) * 0.6 + hash2(x, y, 32) * 0.4
    px(ctx, x, y, pick(W.earth, 0.3 + n * 2.6))
  }
  const rng = createRng(5)
  for (let i = 0; i < 70; i++) {
    const [x, y, w] = [Math.floor(rng() * S), Math.floor(rng() * S), 4 + Math.floor(rng() * 7)]
    for (const [ox, oy] of [[0, 0], [-S, 0], [0, -S], [-S, -S]]) for (let j = 0; j < 5; j++) px(ctx, x + ox + (j === 0 || j === 4 ? 1 : 0), y + oy + j, pick(W.tomb, 2.9 - j * 0.75), w - (j === 0 || j === 4 ? 2 : 0))
  }
  for (let i = 0; i < 160; i++) {
    const [x, y] = [Math.floor(rng() * S), Math.floor(rng() * S)]
    for (let j = 0; j < 3 + rng() * 4; j++) px(ctx, x, (y + j) % S, pick(W.grass, 2.4 - j * 0.5))
  }
  return c
}

import * as THREE from 'three'
import { EQUIPMENT } from '../content/equipment.ts'
import { ITEMS } from '../content/items.ts'
import { makeCanvas } from './pixel.ts'

const SIZE = 24
type Kind = 'weapon' | 'body' | 'head' | 'accessory' | 'heal' | 'qi'

/** 以形狀函式描述輪廓：回傳 0～1 的明暗，null 為透明。受光一律來自左上。 */
const SHAPES: Record<Kind, (x: number, y: number) => number | null> = {
  weapon: (x, y) => {
    const along = x - y + 23
    const across = x + y - 23
    if (along < 6 || along > 42) return null
    if (along > 34 && Math.abs(across) < 5 - Math.abs(along - 38)) return 0.95
    return Math.abs(across) <= 1.5 ? 0.55 - across * 0.18 : null
  },
  body: (x, y) => {
    const dx = Math.abs(x - 11.5)
    if (y < 4 || y > 20 || (y < 7 && dx < 3)) return null
    const half = y < 10 ? 9 - (y < 5 ? 2 : 0) : 5.5 + (y - 10) * 0.15
    if (dx > half) return null
    return dx < 0.8 ? 0.15 : 0.75 - (x - 4) * 0.025 - (y - 4) * 0.015
  },
  head: (x, y) => {
    const dx = Math.abs(x - 11.5)
    if (y >= 15 && y <= 17) return dx <= 10.5 ? 0.6 - (y - 15) * 0.2 : null
    if (y < 5 || y >= 15) return null
    if (y > 12) return dx <= y * 0.62 ? 0.1 : null
    return dx <= (y - 3) * 0.95 ? 0.85 - (x - 5) * 0.035 : null
  },
  accessory: (x, y) => {
    const ring = Math.hypot(x - 11.5, y - 8.5)
    if (ring > 3 && ring < 6.2) return 0.8 - (x + y - 14) * 0.03
    if (y >= 14 && y < 21 && (Math.abs(x - 9) < 1.2 || Math.abs(x - 14) < 1.2)) return 0.55 - (y - 14) * 0.04
    return null
  },
  heal: (x, y) => {
    const dx = Math.abs(x - 11.5)
    if (y >= 3 && y < 6) return dx < 3.5 ? 0.15 : null
    if (y >= 6 && y < 9) return dx < 2.8 ? 0.9 : null
    const r = Math.hypot(x - 11.5, y - 14.5)
    return r < 6.6 ? (y < 12 ? 0.95 : 0.7 - (x + y - 26) * 0.03) : null
  },
  qi: (x, y) => {
    if (y >= 11 && y < 20) {
      if (Math.abs(x - 10.5) < 7 - Math.max(0, y - 16) * 1.2) return y < 13 ? 0.95 : 0.6 - (x - 6) * 0.03
      const handle = Math.hypot(x - 18, y - 14)
      return handle < 3.4 && handle > 1.8 ? 0.5 : null
    }
    return y > 3 && y < 10 && (Math.abs(x - 8 - Math.sin(y)) < 0.9 || Math.abs(x - 13 - Math.sin(y + 2)) < 0.9) ? 1 : null
  },
}

const cache = new Map<string, string>()

/** 裝備與道具的 24x24 像素圖示（data URL）。 */
export function iconFor(id: string): string {
  const cached = cache.get(id)
  if (cached) return cached
  const gear = EQUIPMENT[id] as (typeof EQUIPMENT)[string] | undefined
  const kind: Kind = gear ? gear.slot : ITEMS[id].effect.kind
  const tint = gear ? gear.tint : ITEMS[id].tint
  const ramp = [0.34, 0.6, 0.85, 1.08, 1.35].map((k) => {
    const c = new THREE.Color(tint).getHSL({ h: 0, s: 0, l: 0 })
    return `#${new THREE.Color().setHSL(c.h, c.s, Math.min(0.92, c.l * k)).getHexString()}`
  })
  const [canvas, ctx] = makeCanvas(SIZE, SIZE)
  const shape = SHAPES[kind]
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const v = shape(x, y)
      if (v === null) continue
      const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => shape(x + dx, y + dy) === null)
      ctx.fillStyle = ramp[edge ? 0 : Math.min(4, Math.max(1, Math.round(v * 4)))]
      ctx.fillRect(x, y, 1, 1)
    }
  }
  const url = canvas.toDataURL()
  cache.set(id, url)
  return url
}

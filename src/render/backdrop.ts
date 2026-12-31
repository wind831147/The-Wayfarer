import * as THREE from 'three'
import { toTexture } from './pixel.ts'
import type { SeasonTheme } from './theme.ts'
import { inkMountains, type Peak } from './town/paint.ts'

const PEAKS: Peak[][] = [
  [{ x: 0.13, y: 0.58, w: 0.09, lean: 0.2 }, { x: 0.255, y: 0.86, w: 0.06, lean: -0.25 }, { x: 0.33, y: 0.7, w: 0.05, lean: 0.2 }, { x: 0.41, y: 0.98, w: 0.065, lean: 0.25 }, { x: 0.57, y: 0.56, w: 0.08 }, { x: 0.83, y: 0.9, w: 0.055, lean: 0.2 }, { x: 0.92, y: 0.66, w: 0.08, lean: -0.1 }],
  [{ x: 0.07, y: 0.8, w: 0.08, lean: -0.1 }, { x: 0.2, y: 0.62, w: 0.055, lean: 0.3 }, { x: 0.36, y: 0.64, w: 0.05, lean: -0.1 }, { x: 0.52, y: 0.56, w: 0.08, lean: -0.2 }, { x: 0.73, y: 0.52, w: 0.08, lean: 0.3 }, { x: 0.885, y: 0.95, w: 0.055, lean: -0.2 }],
]

/** 天空的漸層，低處和霧同一個顏色，地面盡頭才接得起來。 */
function skyTexture({ top, mid, low }: NonNullable<SeasonTheme['sky']>): THREE.Texture {
  const canvas = document.createElement('canvas')
  canvas.width = 4
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  const grad = ctx.createLinearGradient(0, 0, 0, 256)
  grad.addColorStop(0, top)
  grad.addColorStop(0.45, mid)
  grad.addColorStop(0.8, low)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 4, 256)
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** 天空與水墨遠山，只有放低的鏡頭看得到。整組跟著鏡頭移，離得再遠也不會被切掉。 */
export function createHorizon(sky: NonNullable<SeasonTheme['sky']>): THREE.Group {
  const { hills } = sky
  const g = new THREE.Group()
  const dome = new THREE.Mesh(new THREE.PlaneGeometry(420, 90), new THREE.MeshBasicMaterial({ map: skyTexture(sky), depthWrite: false, fog: false }))
  dome.position.set(0, 34, -205)
  dome.renderOrder = -20
  g.add(dome)
  hills.forEach(([color, opacity], i) => {
    const [z, scale] = [[-190, 0.24], [-160, 0.19]][i]
    const [w, h] = [900, 170 - i * 20]
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w * scale, h * scale), new THREE.MeshBasicMaterial({ map: toTexture(inkMountains(w, h, PEAKS[i], 60 + i * 13, 0.5 + i * 0.3)), color, opacity, transparent: true, depthWrite: false, fog: false }))
    m.position.set(0, (h * scale) / 2 - 9, z)
    m.renderOrder = -10 + i
    g.add(m)
  })
  return g
}

import * as THREE from 'three'
import type { GameMap, Pt } from '../content/maps/index.ts'

/** 燈籠照到的圈。hot 是正在判定；next 是馬上要變成多大。 */
interface Ring { x: number; z: number; r: number; hot: boolean; next?: number }
interface Mark { at: Pt; near: boolean }

const AROUND = 64
const RINGS = 7

/** 鋪在地面上的一圈光，會跟著高低起伏。 */
class Disc {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  private readonly map: GameMap
  private readonly inner: number

  /** inner 是從半徑的幾成開始畫，1 附近就是一條邊。 */
  constructor(map: GameMap, inner: number, color: string, alpha: (k: number) => number) {
    this.map = map
    this.inner = inner
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((AROUND + 1) * RINGS * 3), 3))
    const c = new THREE.Color(color)
    const colors: number[] = []
    const index: number[] = []
    for (let j = 0; j < RINGS; j++) {
      for (let i = 0; i <= AROUND; i++) {
        colors.push(c.r, c.g, c.b, alpha(j / (RINGS - 1)))
        if (j === 0 || i === 0) continue
        const [a, b] = [j * (AROUND + 1) + i, (j - 1) * (AROUND + 1) + i]
        index.push(a, b, b - 1, a, b - 1, a - 1)
      }
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4))
    geo.setIndex(index)
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }))
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 2
  }

  place(x: number, z: number, r: number, opacity: number): void {
    this.mesh.visible = opacity > 0
    this.mesh.material.opacity = opacity
    const at = this.mesh.geometry.attributes.position as THREE.BufferAttribute
    for (let j = 0; j < RINGS; j++) {
      const rr = r * (this.inner + (1 - this.inner) * (j / (RINGS - 1)))
      for (let i = 0; i <= AROUND; i++) {
        const a = (i / AROUND) * Math.PI * 2
        const px = x + Math.cos(a) * rr
        const pz = z + Math.sin(a) * rr
        at.setXYZ(j * (AROUND + 1) + i, px, this.map.heightAt(px, pz) + 0.06, pz)
      }
    }
    at.needsUpdate = true
  }
}

/** 照關卡走的時候，場景裡多出來的東西：燈籠的光圈、可以做事的光點。 */
export class ActView {
  readonly object = new THREE.Group()
  private readonly map: GameMap
  private readonly pool: Disc
  private readonly edge: Disc
  private readonly warning: Disc
  private readonly marks: THREE.Mesh[] = []
  private readonly gem = new THREE.OctahedronGeometry(0.17)

  constructor(map: GameMap) {
    this.map = map
    this.pool = new Disc(map, 0, '#ff9d45', (k) => 0.55 * (1 - k * 0.75))
    this.edge = new Disc(map, 0.965, '#ffd08a', (k) => Math.sin(Math.PI * k))
    this.warning = new Disc(map, 0.95, '#ff6a3c', (k) => Math.sin(Math.PI * k))
    this.object.add(this.pool.mesh, this.edge.mesh, this.warning.mesh)
  }

  update(time: number, ring: Ring | null, marks: Mark[]): void {
    const { x = 0, z = 0, r = 1, hot = false, next } = ring ?? {}
    this.pool.place(x, z, r, ring ? (hot ? 1 : 0.6) : 0)
    this.edge.place(x, z, r, ring ? (hot ? 1 : 0.4) : 0)
    // 變大之前，先閃一圈待會兒會照到的範圍
    this.warning.place(x, z, next ?? 1, next ? 0.65 + 0.35 * Math.sin(time * 22) : 0)
    while (this.marks.length < marks.length) {
      const m = new THREE.Mesh(this.gem, new THREE.MeshBasicMaterial({ color: '#ffdf8e', fog: false }))
      this.marks.push(m)
      this.object.add(m)
    }
    this.marks.forEach((m, i) => {
      const mark = marks[i] as Mark | undefined
      m.visible = !!mark
      if (!mark) return
      const [mx, mz] = [mark.at[0] + 0.5, mark.at[1] + 0.5]
      m.position.set(mx, this.map.heightAt(mx, mz) + (mark.near ? 0.55 : 0.4) + Math.sin(time * 3 + i) * 0.08, mz)
      m.scale.setScalar(mark.near ? 1.5 : 1).setY(mark.near ? 2.1 : 1.5)
      m.rotation.y = time * 1.6
    })
  }
}

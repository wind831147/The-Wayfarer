import * as THREE from 'three'
import type { GameMap, Pt } from '../content/maps/index.ts'
import { type Pour, PourView } from './pour-view.ts'
import type { Mats } from './town/build.ts'
import { buildThing } from './town/things.ts'

/** 燈籠照到的圈。hot 是正在判定；next 是馬上要變成多大。 */
interface Ring { x: number; z: number; r: number; hot: boolean; next?: number; aside?: boolean }
interface Mark { over: { x: number; z: number; y: number }; near: boolean; must: boolean }
interface Thing { id: string; kind: string; at: Pt }
/** 畫這些要知道的事，由正在玩的那一關提供。 */
interface Scene {
  ring: Ring | null
  marks: Mark[]
  /** 看得到的小物。 */
  things: ReadonlySet<string>
  /** 正在倒茶：倒進哪裡，倒到幾成。 */
  pour: Pour | null
  /** 原地對練：竹竿這時怎麼晃。 */
  drill: { foe: 'swing' | 'away' | 'spin'; choice: string | null; bumped: boolean; time: number } | null
}

const AROUND = 64
const RINGS = 9

/** 鋪在地面上的一圈光，會跟著高低起伏。 */
class Disc {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  private readonly map: GameMap
  private readonly inner: number
  /** 每一圈原本多亮。 */
  private readonly glow: number[] = []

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
      this.glow.push(alpha(j / (RINGS - 1)))
      for (let i = 0; i <= AROUND; i++) {
        colors.push(c.r, c.g, c.b, this.glow[j])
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
    if (!opacity) return
    const at = this.mesh.geometry.attributes.position as THREE.BufferAttribute
    const color = this.mesh.geometry.attributes.color as THREE.BufferAttribute
    const floor = this.map.heightAt(x, z)
    for (let j = 0; j < RINGS; j++) {
      const rr = r * (this.inner + (1 - this.inner) * (j / (RINGS - 1)))
      for (let i = 0; i <= AROUND; i++) {
        const a = (i / AROUND) * Math.PI * 2
        const px = x + Math.cos(a) * rr
        const pz = z + Math.sin(a) * rr
        const y = this.map.heightAt(px, pz)
        // 照不到上一層與下一層：不然光會沿著崖壁拉出尖角
        const level = Math.abs(y - floor) < 1.1
        at.setXYZ(j * (AROUND + 1) + i, px, (level ? y : floor) + 0.06, pz)
        color.setW(j * (AROUND + 1) + i, level ? this.glow[j] : 0)
      }
    }
    at.needsUpdate = color.needsUpdate = true
  }
}

/** 照關卡走的時候，場景裡多出來的東西：燈籠的光圈、可以做事的光點。 */
export class ActView {
  readonly object = new THREE.Group()
  private readonly map: GameMap
  private readonly pool: Disc
  private readonly edge: Disc
  private readonly warning: Disc
  private readonly marks: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = []
  /** 現在按下去會做的那一個，腳下畫一圈。 */
  private readonly chosen: Disc
  private readonly things = new Map<string, THREE.Object3D>()
  private pole: THREE.Object3D | null = null
  private readonly tea: PourView
  private readonly gem = new THREE.OctahedronGeometry(0.17)

  constructor(map: GameMap) {
    this.map = map
    this.pool = new Disc(map, 0, '#ff9d45', (k) => 0.55 * (1 - k * 0.75))
    this.edge = new Disc(map, 0.965, '#ffd08a', (k) => Math.sin(Math.PI * k))
    this.warning = new Disc(map, 0.95, '#ff6a3c', (k) => Math.sin(Math.PI * k))
    this.chosen = new Disc(map, 0.86, '#ffe2a0', (k) => Math.sin(Math.PI * k))
    this.tea = new PourView(map)
    this.object.add(this.tea.object, this.pool.mesh, this.edge.mesh, this.warning.mesh, this.chosen.mesh)
  }

  /** 換上這一關的小物。materials 是地圖共用的材質，四季沒有。 */
  setThings(things: Thing[], materials: Mats | null): void {
    for (const view of this.things.values()) {
      this.object.remove(view)
      // 材質是整張地圖共用的，只收幾何
      view.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); else if (o instanceof THREE.Sprite) { o.material.map?.dispose(); o.material.dispose() } })
    }
    this.things.clear()
    this.pole = null
    if (!materials) return
    for (const { id, kind, at: [x, z] } of things) {
      const view = buildThing(materials, kind)
      view.position.set(x + 0.5, this.map.heightAt(x + 0.5, z + 0.5), z + 0.5)
      this.things.set(id, view)
      this.object.add(view)
      if (kind === 'pole') this.pole = view.children[0]
    }
  }

  /** 晾衣的竹竿：照動作描述晃，打完那一下停住。主角站在西邊。 */
  private swing(time: number, drill: Scene['drill']): void {
    if (!this.pole) return
    const { rotation } = this.pole
    const goal = !drill ? Math.sin(time * 1.3) * 0.05
      : drill.choice ? (drill.bumped ? -0.55 : drill.choice === 'attack' ? 0.95 : drill.foe === 'swing' ? -0.3 : 0.1) * Math.exp(-drill.time * 1.4) * Math.cos(drill.time * 7)
        : drill.foe === 'swing' ? -0.42 + Math.sin(time * 4.2) * 0.3 : 0.5 + Math.sin(time * 2) * 0.08
    rotation.z += (goal - rotation.z) * 0.22
    rotation.y = drill?.foe === 'spin' && !drill.choice ? time * 5 : rotation.y * 0.9
    rotation.x = drill?.foe === 'spin' && !drill.choice ? 0.35 : 0
  }

  update(time: number, { ring: light, marks, things, drill, pour }: Scene): void {
    this.tea.update(time, pour)
    const ring = light?.aside ? null : light
    for (const [id, view] of this.things) view.visible = things.has(id)
    this.swing(time, drill)
    const { x = 0, z = 0, r = 1, hot = false, next } = ring ?? {}
    this.pool.place(x, z, r, ring ? (hot ? 1 : 0.6) : 0)
    this.edge.place(x, z, r, ring ? (hot ? 1 : 0.4) : 0)
    // 變大之前，先閃一圈待會兒會照到的範圍
    this.warning.place(x, z, next ?? 1, next ? 0.65 + 0.35 * Math.sin(time * 22) : 0)
    while (this.marks.length < marks.length) {
      const m = new THREE.Mesh(this.gem, new THREE.MeshBasicMaterial({ color: '#ffdf8e', fog: false, transparent: true }))
      this.marks.push(m)
      this.object.add(m)
    }
    this.marks.forEach((m, i) => {
      const mark = marks[i] as Mark | undefined
      m.visible = !!mark
      if (!mark) return
      const { x: mx, z: mz, y } = mark.over
      m.position.set(mx, this.map.heightAt(mx, mz) + y + (mark.near ? 0.6 : 0.4) + Math.sin(time * 3 + i) * 0.08, mz)
      m.scale.setScalar(mark.near ? 1.7 : 0.9).setY(mark.near ? 2.4 : 1.3)
      m.material.opacity = mark.near ? 1 : 0.6
      m.material.color.set(mark.must ? '#ffdf8e' : '#dcebe4')
      m.rotation.y = time * 1.6
    })
    const near = marks.find((m) => m.near)?.over
    this.chosen.place(near?.x ?? 0, near?.z ?? 0, 0.72 + Math.sin(time * 5) * 0.04, near ? 1 : 0)
  }
}

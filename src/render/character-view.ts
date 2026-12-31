import * as THREE from 'three'
import type { CharacterDef } from '../characters/index.ts'
import { type Figure, FIGURES, type Limb, type Part } from './figures.ts'

const WHITE = new THREE.Color('#ffffff')

/** 身體擺成什麼樣子。carry 是平常；其餘是劇情與比武用的。 */
export type BodyStance = 'carry' | 'idle' | 'step' | 'windup' | 'press' | 'open' | 'strike' | 'guard' | 'down' | 'crouch' | 'sit' | 'bow'

/** 一種樣子的數值：身體前傾、蹲多低、左右手與竹竿的位置角度。 */
interface Shape { lean: number; drop: number; armL: number; armR: number; staff: [x: number, y: number, z: number, rx: number, ry: number, rz: number]; legs: number }
const shape = (s: Partial<Shape>): Shape => ({ lean: 0, drop: 0, armL: 0, armR: 0, staff: [0, 0.62, -0.3, 0, 0, 0.5], legs: 0, ...s })
/** 竹竿的 x、z 是格，y 是身高的幾成。長的一端朝上；rx 往前倒。 */
const SHAPES: Record<BodyStance, Shape> = {
  carry: shape({}),
  idle: shape({ lean: 0.08, armL: -0.9, armR: -1.1, staff: [0.02, 0.52, 0.34, 0.75, 0, 0.15], legs: 0.25 }),
  step: shape({ lean: 0.22, armL: -1, armR: -1.2, staff: [0.02, 0.5, 0.42, 1.05, 0, 0.1], legs: 0.55 }),
  // 身體後仰、武器拉到背後，停住不動
  windup: shape({ lean: -0.42, armL: 0.9, armR: 1.4, staff: [0, 0.68, -0.72, -1.25, 0, 0], legs: 0.7 }),
  press: shape({ lean: 0.3, armL: -2.7, armR: -2.7, staff: [0, 1.22, 0.05, -0.75, 0, 0], legs: 0.6 }),
  open: shape({ lean: 0.62, drop: 0.06, armL: -0.9, armR: -0.5, staff: [0.1, 0.24, 0.8, 1.5, 0, 0.2], legs: 0.9 }),
  strike: shape({ lean: 0.5, armL: -1.5, armR: -1.6, staff: [0, 0.5, 0.95, 1.42, 0, 0], legs: 0.8 }),
  // 武器直立擋在身前
  guard: shape({ lean: -0.06, drop: 0.08, armL: -1.35, armR: -1.35, staff: [0, 0.6, 0.42, 0.05, 0, 0.12], legs: 0.35 }),
  down: shape({ lean: -0.5, drop: 0.34, armL: 0.5, armR: 0.5, staff: [0.5, 0.1, 0.2, 1.5, 0, 0], legs: 1.35 }),
  crouch: shape({ lean: 0.35, drop: 0.22, armL: -0.6, armR: -0.6, legs: 0.5 }),
  sit: shape({ lean: -0.18, drop: 0.3, armL: -0.4, armR: -0.4, staff: [0.5, 0.08, 0.1, 1.5, 0, 0], legs: 1.35 }),
  bow: shape({ lean: 0.6, armL: -0.9, armR: -0.9 }),
}

/** 手上燈籠的樣子。 */
export interface LampState { lit: boolean; up: boolean; back: boolean; sway: number }

/** 積木人（主角與 NPC 共用）；日後換成 sprite 時只需替換這個檔案。沒有造型資料的角色是一個方塊。 */
export class CharacterView {
  readonly object = new THREE.Group()
  /** 這一格要擺的樣子；會自己平順地換過去。 */
  stance: BodyStance = 'carry'
  /** 正在用多快的速度移動（格／秒），決定步伐。 */
  speed = 0
  /** 舉手揮著，要人跟上。 */
  waving = false
  private readonly body = new THREE.Group()
  private readonly trunk = new THREE.Group()
  private readonly limbs = new Map<Limb, THREE.Group>()
  private readonly materials: { material: THREE.MeshLambertMaterial; color: THREE.Color }[] = []
  private readonly height: number
  private readonly figure: Figure | undefined
  private readonly staff: THREE.Group | null = null
  private readonly lantern = new THREE.Group()
  private readonly now: Shape = shape({})
  private lampSwing = 0
  private lampSeen = 0
  private lampTilt = 0
  private stride = 0

  constructor(def: CharacterDef, silhouette = false) {
    const [w, h] = def.appearance.size
    this.height = h
    this.figure = FIGURES[def.id]
    this.body.add(this.trunk)
    this.object.add(this.body)
    const parts: Part[] = this.figure?.parts ?? [[[w, h, w], [0, h / 2, 0], def.appearance.color]]
    for (const part of parts) this.addPart(part, silhouette)
    if (this.figure?.staff) this.trunk.add(this.staff = this.buildStaff(this.figure.staff, silhouette))
    this.buildLantern()
    this.pull(1)
  }

  private addPart([[w, h, d], [x, y, z], color, limb]: Part, silhouette: boolean): void {
    let parent: THREE.Group = this.trunk
    const pivot = new THREE.Vector3()
    if (limb) {
      const known = this.limbs.get(limb)
      if (known) pivot.copy(known.position)
      // 關節在這個部位第一塊的上緣；頭與馬尾在下緣、前緣
      else pivot.set(x, limb === 'head' ? y - h / 2 : limb === 'tail' ? y : limb.startsWith('leg') ? 0.32 : y + h / 2, limb === 'tail' ? z + d / 2 : 0)
      parent = known ?? new THREE.Group()
      if (!known) {
        parent.position.copy(pivot)
        this.limbs.set(limb, parent)
        ;(limb.startsWith('leg') ? this.body : this.trunk).add(parent)
      }
    }
    const geo = new THREE.BoxGeometry(w, h, d)
    geo.translate(x - pivot.x, y - pivot.y, z - pivot.z)
    this.addMesh(geo, color, parent, silhouette)
  }

  private addMesh(geo: THREE.BufferGeometry, hex: string, parent: THREE.Object3D, silhouette: boolean): THREE.Mesh {
    const color = new THREE.Color(hex)
    const material = new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.12 })
    this.materials.push({ material, color })
    const mesh = new THREE.Mesh(geo, material)
    mesh.castShadow = true
    mesh.renderOrder = 3
    parent.add(mesh)
    if (!silhouette) return mesh
    // 看得見的地方先記下來，剪影才不會疊在自己的手腳上
    Object.assign(material, { stencilWrite: true, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp })
    // 被樹或房子擋住時顯示剪影，玩家永遠找得到自己
    const ghost = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.4, depthFunc: THREE.GreaterDepth, depthWrite: false, stencilWrite: true, stencilFunc: THREE.EqualStencilFunc, stencilRef: 0, stencilZPass: THREE.IncrementStencilOp }))
    ghost.renderOrder = 4
    parent.add(ghost)
    return mesh
  }

  private buildStaff({ length, color, node }: NonNullable<Figure['staff']>, silhouette: boolean): THREE.Group {
    const g = new THREE.Group()
    this.addMesh(new THREE.CylinderGeometry(0.045, 0.052, length, 6), color, g, silhouette)
    for (let y = -length / 2 + 0.25; y < length / 2; y += 0.42) {
      const ring = new THREE.CylinderGeometry(0.058, 0.058, 0.035, 6)
      ring.translate(0, y, 0)
      this.addMesh(ring, node, g, false)
    }
    return g
  }

  private buildLantern(): void {
    const paper = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.32, 0.26), new THREE.MeshBasicMaterial({ color: '#ffd68a', fog: false }))
    paper.position.y = -0.34
    const cap = (y: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.18), new THREE.MeshLambertMaterial({ color: '#4a2f20' }))
      m.position.y = y
      return m
    }
    const rope = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.18, 0.02), new THREE.MeshLambertMaterial({ color: '#4a2f20' }))
    rope.position.y = -0.09
    this.lantern.add(paper, cap(-0.17), cap(-0.52), rope)
    this.lantern.visible = false
    this.body.add(this.lantern)
  }

  /** 燈籠在世界裡的位置，用來放光。 */
  lampAt(target: THREE.Vector3): THREE.Vector3 {
    return this.lantern.localToWorld(target.set(0, -0.34, 0))
  }

  setLamp({ lit, up, back, sway }: LampState, dt: number): void {
    this.lantern.visible = lit
    if (!lit) return
    if (sway !== this.lampSeen) {
      this.lampSeen = sway
      this.lampSwing = 1.1
    }
    this.lampSwing = Math.max(0, this.lampSwing - dt)
    const k = 1 - Math.exp(-9 * dt)
    this.lampTilt += ((up ? 1 : back ? -0.7 : 0) - this.lampTilt) * k
    const hand = this.figure?.hand ?? this.height * 0.45
    this.lantern.position.set(0.4, hand + Math.max(0, this.lampTilt) * 0.95 + (back ? 0.1 : 0), 0.18 + this.lampTilt * 0.42)
    this.lantern.rotation.z = Math.sin(this.lampSwing * 11) * 0.5 * this.lampSwing
  }

  /** 站著時的呼吸起伏；說話時幅度加大。 */
  idle(time: number, talking: boolean): void {
    const wave = Math.sin(time * (talking ? 11 : 2.4) + this.object.position.x)
    this.body.position.y = 0
    this.body.scale.set(1 - wave * 0.015, 1 + wave * (talking ? 0.045 : 0.012), 1 - wave * 0.015)
  }

  setColor(hex: string): void {
    for (const { material, color } of this.materials) { color.set(hex); material.color.copy(color) }
  }

  /** 戰鬥姿勢：縮放整體並以白光表示受擊；pose() 不帶參數即復原。 */
  pose(scaleX = 1, scaleY = 1, flash = 0): void {
    this.object.scale.set(scaleX, scaleY, scaleX)
    this.glow(flash)
  }

  /** 受擊的白光，0 是沒有。 */
  glow(flash: number): void {
    for (const { material, color } of this.materials) {
      material.emissive.copy(color).lerp(WHITE, flash)
      material.emissiveIntensity = 0.12 + flash * 0.7
    }
  }

  /** 朝向。0 是面對鏡頭。 */
  face(angle: number): void {
    this.body.rotation.y = angle
  }

  dispose(): void {
    this.object.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      o.geometry.dispose()
      ;(o.material as THREE.Material).dispose()
    })
  }

  /** 走路的步伐；站著不動時收腳。 */
  update(dt: number): void {
    const { speed } = this
    // 走路時彈跳並擠壓，讓方塊也有步伐感
    this.stride = speed > 0.1 ? this.stride + dt * (5 + speed * 1.3) : 0
    const hop = Math.abs(Math.sin(this.stride))
    this.body.position.y = hop * (this.figure ? 0.07 : 0.13)
    const squash = this.figure ? 0.4 : 1
    this.body.scale.set(1 + (0.06 - hop * 0.1) * squash, 1 + (-0.06 + hop * 0.12) * squash, 1 + (0.06 - hop * 0.1) * squash)
  }

  /** 往要擺的樣子靠近，加上走路時手腳的擺動。每格都要呼叫。 */
  settle(dt: number, time: number): void {
    if (!this.figure) return
    this.pull(1 - Math.exp(-(this.stance === 'strike' ? 34 : 15) * dt))
    const swing = Math.sin(this.stride) * Math.min(1, this.speed / 4) * 0.75
    const { now } = this
    this.limb('legL', -now.legs + swing)
    this.limb('legR', now.legs * (this.stance === 'down' || this.stance === 'sit' ? -1 : 1) - swing)
    this.limb('armL', now.armL - swing * 0.8)
    this.limb('armR', this.waving ? -2.7 + Math.sin(time * 13) * 0.35 : now.armR + swing * 0.8)
    // 站著時垂在背後，跑起來往後飄平
    const fly = Math.min(1, this.speed / 5.5)
    this.limb('tail', (fly - 1) * (this.figure.droop ?? 0) + fly * 0.16 + Math.sin(time * 2.6) * 0.06 + Math.sin(this.stride * 2) * 0.12)
  }

  private limb(id: Limb, angle: number): void {
    const g = this.limbs.get(id)
    if (g) g.rotation.x = angle
  }

  private pull(k: number): void {
    const to = SHAPES[this.stance]
    const { now, staff, figure, height } = this
    now.lean += (to.lean - now.lean) * k
    now.drop += (to.drop - now.drop) * k
    now.armL += (to.armL - now.armL) * k
    now.armR += (to.armR - now.armR) * k
    now.legs += (to.legs - now.legs) * k
    this.trunk.rotation.x = now.lean
    this.trunk.position.y = -now.drop * height * 0.62
    if (!staff) return
    // 平常拄在手上的人，站好時竹竿直直立在身邊
    const goal = this.stance === 'carry' && figure!.staff!.carry === 'hand' ? HELD : to.staff
    now.staff = now.staff.map((v, i) => v + (goal[i] - v) * k) as Shape['staff']
    const [x, y, z, rx, ry, rz] = now.staff
    staff.position.set(x, y * height, z)
    staff.rotation.set(rx, ry, rz)
  }
}
const HELD: Shape['staff'] = [-0.4, 0.66, 0.12, 0.04, 0, 0]

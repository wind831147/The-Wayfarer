import * as THREE from 'three'
import type { CharacterDef } from '../characters/index.ts'
import type { BodyStance, CharacterView } from './body.ts'
import { PEOPLE, Person } from './person.ts'

/** silhouette 是被擋住時要顯示剪影，給主角用。 */
export function characterView(def: CharacterDef, silhouette = false): CharacterView {
  return PEOPLE[def.id] ? new Person(def, PEOPLE[def.id], silhouette) : new Block(def, silhouette)
}

const WHITE = new THREE.Color('#ffffff')

/** 還沒有圖的角色：一個方塊。 */
class Block implements CharacterView {
  readonly object = new THREE.Group()
  stance: BodyStance = 'carry'
  speed = 0
  waving = false
  light = 0.12
  private readonly body = new THREE.Group()
  private readonly material: THREE.MeshLambertMaterial
  private readonly height: number
  private stride = 0
  private flash = 0

  constructor(def: CharacterDef, silhouette: boolean) {
    const { size: [w, h], color } = def.appearance
    this.height = h
    this.material = new THREE.MeshLambertMaterial({ color, emissive: color })
    const geo = new THREE.BoxGeometry(w, h, w)
    geo.translate(0, h / 2, 0)
    const mesh = new THREE.Mesh(geo, this.material)
    mesh.castShadow = true
    this.body.add(mesh)
    // 被樹或房子擋住時顯示剪影，玩家永遠找得到自己
    if (silhouette) this.body.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.4, depthFunc: THREE.GreaterDepth, depthWrite: false })))
    this.object.add(this.body)
  }

  wear(): void {}

  lampAt(target: THREE.Vector3): THREE.Vector3 {
    return target.copy(this.object.position).setY(this.object.position.y + this.height * 0.5)
  }

  setLamp(): void {}

  setColor(hex: string): void {
    this.material.color.set(hex)
  }

  pose(scaleX = 1, scaleY = 1, flash = 0): void {
    this.object.scale.set(scaleX, scaleY, scaleX)
    this.glow(flash)
  }

  glow(flash: number): void {
    this.flash = flash
  }

  face(): void {}

  update(dt: number, time: number, talking: boolean): void {
    this.material.emissive.copy(this.material.color).lerp(WHITE, this.flash)
    this.material.emissiveIntensity = this.light + this.flash * 0.7
    this.stride = this.speed > 0.1 ? this.stride + dt * (5 + this.speed * 1.3) : 0
    if (this.stride) {
      // 走路時彈跳並擠壓，讓方塊也有步伐感
      const hop = Math.abs(Math.sin(this.stride))
      this.body.position.y = hop * 0.13
      this.body.scale.set(1.06 - hop * 0.1, 0.94 + hop * 0.12, 1.06 - hop * 0.1)
      return
    }
    // 站著時的呼吸起伏；說話時幅度加大
    const wave = Math.sin(time * (talking ? 11 : 2.4) + this.object.position.x)
    this.body.position.y = 0
    this.body.scale.set(1 - wave * 0.015, 1 + wave * (talking ? 0.045 : 0.012), 1 - wave * 0.015)
  }

  dispose(): void {
    this.object.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      o.geometry.dispose()
      ;(o.material as THREE.Material).dispose()
    })
  }
}

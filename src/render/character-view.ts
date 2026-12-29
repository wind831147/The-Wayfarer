import * as THREE from 'three'
import type { CharacterDef } from '../content/types.ts'

/** 色塊角色（主角與 NPC 共用）；日後換成 sprite 時只需替換這個檔案。 */
export class CharacterView {
  readonly object = new THREE.Group()
  private readonly body = new THREE.Group()
  private stride = 0

  constructor(def: CharacterDef, silhouette = false) {
    const [w, h] = def.appearance.size
    const geo = new THREE.BoxGeometry(w, h, w)
    geo.translate(0, h / 2, 0)
    const color = new THREE.Color(def.appearance.color)
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.18 }))
    mesh.castShadow = true
    mesh.renderOrder = 3
    this.body.add(mesh)
    this.object.add(this.body)
    if (!silhouette) return
    // 被樹或房子擋住時顯示剪影，玩家永遠找得到自己
    const ghost = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, depthFunc: THREE.GreaterDepth, depthWrite: false }))
    ghost.renderOrder = 4
    this.body.add(ghost)
  }

  /** 站著時的呼吸起伏；說話時幅度加大。 */
  idle(time: number, talking: boolean): void {
    const wave = Math.sin(time * (talking ? 11 : 2.4) + this.object.position.x)
    this.body.scale.set(1 - wave * 0.015, 1 + wave * (talking ? 0.06 : 0.025), 1 - wave * 0.015)
  }

  update(dt: number, speed: number): void {
    // 走路時彈跳並擠壓，讓方塊也有步伐感
    this.stride = speed > 0.1 ? this.stride + dt * (5 + speed * 1.3) : 0
    const hop = Math.abs(Math.sin(this.stride))
    this.body.position.y = hop * 0.13
    this.body.scale.set(1.06 - hop * 0.1, 0.94 + hop * 0.12, 1.06 - hop * 0.1)
  }
}

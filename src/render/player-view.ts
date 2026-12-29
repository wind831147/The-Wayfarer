import * as THREE from 'three'
import type { CharacterDef } from '../content/types.ts'

/** 色塊角色；日後換成 sprite 時只需替換這個檔案。 */
export class PlayerView {
  readonly object = new THREE.Group()
  private readonly body = new THREE.Group()
  private stride = 0

  constructor(def: CharacterDef) {
    const [w, h] = def.appearance.size
    const geo = new THREE.BoxGeometry(w, h, w)
    geo.translate(0, h / 2, 0)
    const color = new THREE.Color(def.appearance.color)
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.18 }))
    mesh.castShadow = true
    mesh.renderOrder = 3
    // 被樹或房子擋住時顯示剪影，玩家永遠找得到自己
    const ghost = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, depthFunc: THREE.GreaterDepth, depthWrite: false }))
    ghost.renderOrder = 4
    this.body.add(mesh, ghost)
    this.object.add(this.body)
  }

  update(dt: number, speed: number): void {
    // 走路時彈跳並擠壓，讓方塊也有步伐感
    this.stride = speed > 0.1 ? this.stride + dt * (5 + speed * 1.3) : 0
    const hop = Math.abs(Math.sin(this.stride))
    this.body.position.y = hop * 0.13
    this.body.scale.set(1.06 - hop * 0.1, 0.94 + hop * 0.12, 1.06 - hop * 0.1)
  }
}

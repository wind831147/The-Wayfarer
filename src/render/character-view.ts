import * as THREE from 'three'
import type { CharacterDef } from '../characters/index.ts'

const WHITE = new THREE.Color('#ffffff')

/** 色塊角色（主角與 NPC 共用）；日後換成 sprite 時只需替換這個檔案。 */
export class CharacterView {
  readonly object = new THREE.Group()
  private readonly body = new THREE.Group()
  private readonly material: THREE.MeshLambertMaterial
  private readonly color: THREE.Color
  private stride = 0
  /** 正在用多快的速度移動（格／秒），決定步伐。 */
  speed = 0

  constructor(def: CharacterDef, silhouette = false) {
    const [w, h] = def.appearance.size
    const geo = new THREE.BoxGeometry(w, h, w)
    geo.translate(0, h / 2, 0)
    const color = new THREE.Color(def.appearance.color)
    this.color = color
    this.material = new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.18 })
    const mesh = new THREE.Mesh(geo, this.material)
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

  setColor(color: string): void {
    this.color.set(color)
    this.material.color.set(color)
  }

  /** 戰鬥姿勢：縮放整體並以白光表示受擊；pose() 不帶參數即復原。 */
  pose(scaleX = 1, scaleY = 1, flash = 0): void {
    this.object.scale.set(scaleX, scaleY, scaleX)
    this.material.emissive.copy(this.color).lerp(WHITE, flash)
    this.material.emissiveIntensity = 0.18 + flash * 0.7
  }

  dispose(): void {
    this.object.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      o.geometry.dispose()
      ;(o.material as THREE.Material).dispose()
    })
  }

  /** 朝向與姿勢。0 是面對鏡頭。 */
  face(angle: number, crouch = false): void {
    this.body.rotation.y = angle
    this.object.scale.y = crouch ? 0.62 : 1
  }

  /** 走路的步伐；站著不動時收腳。 */
  update(dt: number): void {
    const { speed } = this
    // 走路時彈跳並擠壓，讓方塊也有步伐感
    this.stride = speed > 0.1 ? this.stride + dt * (5 + speed * 1.3) : 0
    const hop = Math.abs(Math.sin(this.stride))
    this.body.position.y = hop * 0.13
    this.body.scale.set(1.06 - hop * 0.1, 0.94 + hop * 0.12, 1.06 - hop * 0.1)
  }
}

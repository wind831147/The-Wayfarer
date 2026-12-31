import * as THREE from 'three'
import type { GameMap } from '../content/maps/index.ts'

/** 倒進哪裡（世界座標的格子中央），倒到幾成。 */
export interface Pour { x: number; z: number; k: number }

/** 茶盞在碑前石座上的位置，相對於格子中央。 */
const CUP = { x: 0.05, y: 0.3, z: 0.3 }
/** 壺嘴比茶盞高多少、偏多少。人站在西邊。 */
const SPOUT = { x: -0.06, y: 0.72 }
/** 一盞茶冒幾秒熱氣。 */
const STEAM = 3.4
const PUFFS = 4

/** 倒茶：一把壺傾過來、一道茶落進盞裡，倒好以後冒一會兒熱氣。鏡頭拉得很遠，所以都比真的大一點。 */
export class PourView {
  readonly object = new THREE.Group()
  private readonly map: GameMap
  private readonly pot = new THREE.Group()
  private readonly stream: THREE.Mesh
  private readonly puffs: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = []
  private steaming: { x: number; z: number; from: number }[] = []
  private last: Pour | null = null

  constructor(map: GameMap) {
    this.map = map
    const clay = new THREE.MeshLambertMaterial({ color: '#a5653c', emissive: '#a5653c', emissiveIntensity: 0.5 })
    const part = (geo: THREE.BufferGeometry, x: number, y: number, turn = 0) => {
      const m = new THREE.Mesh(geo, clay)
      m.position.set(x, y, 0)
      m.rotation.z = turn
      this.pot.add(m)
    }
    // 原點在壺嘴，壺身在西邊
    part(new THREE.SphereGeometry(0.2, 10, 8), -0.36, -0.06)
    part(new THREE.CylinderGeometry(0.035, 0.065, 0.24, 6), -0.1, -0.03, -0.9)
    part(new THREE.SphereGeometry(0.05, 6, 5), -0.36, 0.17)
    part(new THREE.TorusGeometry(0.13, 0.03, 5, 10), -0.58, -0.02)
    this.stream = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.035, 1, 6).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ color: '#f0c070', fog: false }))
    const puff = new THREE.SphereGeometry(0.09, 7, 6)
    for (let i = 0; i < PUFFS * 3; i++) {
      const m = new THREE.Mesh(puff, new THREE.MeshBasicMaterial({ color: '#dfe9ec', transparent: true, depthWrite: false }))
      this.puffs.push(m)
      this.object.add(m)
    }
    this.object.add(this.pot, this.stream)
  }

  update(time: number, pour: Pour | null): void {
    if (!pour && this.last) this.steaming = [...this.steaming.slice(-2), { x: this.last.x, z: this.last.z, from: time }]
    this.last = pour
    this.pot.visible = !!pour
    this.stream.visible = !!pour && pour.k > 0.3
    if (pour) {
      const y = this.map.heightAt(pour.x, pour.z) + CUP.y
      this.pot.position.set(pour.x + CUP.x + SPOUT.x, y + SPOUT.y, pour.z + CUP.z)
      this.pot.rotation.z = -Math.min(1, pour.k / 0.3) * 0.75
      this.stream.position.set(pour.x + CUP.x, y + SPOUT.y - 0.03, pour.z + CUP.z)
      this.stream.scale.y = SPOUT.y * Math.min(1, (pour.k - 0.3) / 0.15)
    }
    this.steaming = this.steaming.filter((s) => time - s.from < STEAM)
    this.puffs.forEach((m, i) => {
      const s = this.steaming[Math.floor(i / PUFFS)]
      m.visible = !!s
      if (!s) return
      const age = time - s.from
      const k = (age * 0.55 + (i % PUFFS) / PUFFS) % 1
      m.position.set(s.x + CUP.x + Math.sin(k * 5 + i) * 0.08, this.map.heightAt(s.x, s.z) + CUP.y + 0.1 + k * 0.95, s.z + CUP.z)
      m.scale.setScalar(0.6 + k * 1.3)
      m.material.opacity = 0.42 * Math.sin(Math.PI * k) * Math.min(1, (STEAM - age) / 0.8)
    })
  }
}

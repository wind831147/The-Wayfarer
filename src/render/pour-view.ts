import * as THREE from 'three'
import type { GameMap } from '../content/maps/index.ts'
import { makeCanvas, PPU, toTexture } from './pixel.ts'
import { CUP } from './town/things.ts'

/** 倒進哪裡（世界座標的格子中央），倒到幾成。 */
export interface Pour { x: number; z: number; k: number }

/** 壺嘴比盞口高多少（格）。 */
const HIGH = 0.52
/** 前幾成的時間把壺傾過來，之後才有茶。 */
const TIP = 0.3
/** 一盞茶冒幾秒熱氣。 */
const STEAM = 3.4
const PUFFS = 5

/** 一把陶壺，壺嘴在右上角。 */
const POT = [
  '.......kk........',
  '......kbbk.......',
  '..kkkkccddkkk...k',
  '.k..kbccdddbk..kd',
  'k..kbbcccddbbkkdk',
  'k..kabbcccccbbbk.',
  'k..kabbbcccbbbk..',
  '.k.kaabbbbbbbk...',
  '..kkkaaabbbbk....',
  '.....kkkkkkk.....',
]
const CLAY: Record<string, string> = { k: '#22130f', a: '#54301f', b: '#7d4a30', c: '#a96c45', d: '#dba673' }

function pixels(rows: string[], colors: Record<string, string>): THREE.Texture {
  const [canvas, ctx] = makeCanvas(rows[0].length, rows.length)
  rows.forEach((row, y) => [...row].forEach((c, x) => {
    if (!colors[c]) return
    ctx.fillStyle = colors[c]
    ctx.fillRect(x, y, 1, 1)
  }))
  return toTexture(canvas)
}

/** 倒茶：一把壺傾過來、一道茶落進盞裡，倒好以後冒一會兒熱氣。鏡頭拉得很遠，所以壺比真的大一點。 */
export class PourView {
  readonly object = new THREE.Group()
  private readonly map: GameMap
  private readonly pot: THREE.Mesh
  private readonly stream: THREE.Mesh
  private readonly puffs: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = []
  private steaming: { x: number; z: number; from: number }[] = []
  private last: Pour | null = null

  constructor(map: GameMap) {
    this.map = map
    const [w, h] = [POT[0].length / PPU, POT.length / PPU]
    // 原點在壺嘴
    this.pot = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(-w / 2, -h / 2 + 2 / PPU, 0), new THREE.MeshBasicMaterial({ map: pixels(POT, CLAY), alphaTest: 0.5 }))
    this.stream = new THREE.Mesh(new THREE.PlaneGeometry(2 / PPU, 1).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ color: '#fff0b8', fog: false }))
    const puff = new THREE.PlaneGeometry(3 / PPU, 3 / PPU)
    for (let i = 0; i < PUFFS * 3; i++) {
      const m = new THREE.Mesh(puff, new THREE.MeshBasicMaterial({ color: '#eef4f4', transparent: true, depthWrite: false }))
      m.renderOrder = 4
      this.puffs.push(m)
      this.object.add(m)
    }
    this.object.add(this.pot, this.stream)
  }

  update(time: number, pour: Pour | null): void {
    if (!pour && this.last) this.steaming = [...this.steaming.slice(-2), { x: this.last.x, z: this.last.z, from: time }]
    this.last = pour
    this.pot.visible = !!pour
    this.stream.visible = !!pour && pour.k > TIP
    if (pour) {
      const y = this.map.heightAt(pour.x, pour.z) + CUP.y
      this.pot.position.set(pour.x + CUP.x - 0.02, y + HIGH, pour.z + CUP.z + 0.05)
      this.pot.rotation.z = -Math.min(1, pour.k / TIP) * 0.6
      this.stream.position.set(pour.x + CUP.x, y + HIGH - 0.02, pour.z + CUP.z + 0.04)
      this.stream.scale.y = HIGH * Math.min(1, (pour.k - TIP) / 0.15)
    }
    this.steaming = this.steaming.filter((s) => time - s.from < STEAM)
    this.puffs.forEach((m, i) => {
      const s = this.steaming[Math.floor(i / PUFFS)]
      m.visible = !!s
      if (!s) return
      const age = time - s.from
      const k = (age * 0.5 + (i % PUFFS) / PUFFS) % 1
      const step = (v: number) => Math.round(v * PPU) / PPU
      m.position.set(step(s.x + CUP.x + Math.sin(k * 6 + (i % 2) * 2) * 0.1), step(this.map.heightAt(s.x, s.z) + CUP.y + 0.06 + k * 0.85), s.z + CUP.z + 0.05)
      m.scale.setScalar(k < 0.5 ? 1 : 1.67)
      m.material.opacity = 0.5 * Math.sin(Math.PI * k) * Math.min(1, (STEAM - age) / 0.8)
    })
  }
}

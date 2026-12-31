import * as THREE from 'three'
import type { CharacterDef } from '../characters/index.ts'
import { type Atlas, type Clip, loadAtlas, pixelTexture } from './atlas.ts'
import type { BodyStance, CharacterView, LampState } from './body.ts'
import { PPU } from './pixel.ts'

/** 一個人用哪幾張圖集，檔名在 public/characters/ 底下。 */
interface Sheets {
  field: string
  battle?: string
  /** 手上的活，只有正面。 */
  busy?: string
  /** 提著燈籠時走路用的，手是伸出去的。 */
  lamp?: string
}
export const PEOPLE: Record<string, Sheets> = {
  yu8: { field: 'yu8/field', battle: 'yu8/battle' },
  ch9: { field: 'ch9/field', battle: 'ch9/battle' },
  yu13rag: { field: 'yu13rag/field', battle: 'yu13rag/battle' },
  yu13: { field: 'yu13/field', battle: 'yu13/battle' },
  yu: { field: 'yu/field', battle: 'yu/battle' },
  ch13: { field: 'ch13/field', battle: 'ch13/battle' },
  cheng16: { field: 'cheng16/field', battle: 'cheng16/battle' },
  cheng: { field: 'cheng/field', battle: 'cheng/battle' },
  luo: { field: 'luo/field', busy: 'luo/busy' },
  ma: { field: 'ma/field', busy: 'ma/busy' },
  dou: { field: 'dou/field', busy: 'dou/busy' },
  ding: { field: 'ding/field', busy: 'ding/busy' },
  fang: { field: 'fang/field', busy: 'fang/busy' },
  he: { field: 'he/field', busy: 'he/busy' },
  cai: { field: 'cai/field', busy: 'cai/busy' },
  bo: { field: 'bo/field', busy: 'bo/busy' },
  pig: { field: 'pig/field' },
  // 彎腰撿紙的時候
  boPick: { field: 'bo/field', busy: 'boPick/busy' },
  xu: { field: 'xuUp/field', busy: 'xu/busy' },
  thief: { field: 'thief/field', battle: 'thief/battle' },
  // 以下是換造型用的：竹竿脫手、竹竿斷了、多一把傘、只剩傘、挑水、抱著紙
  yuEmpty: { field: 'yuEmpty/field', battle: 'yuEmpty/battle' },
  yuBare: { field: 'yuBare/field', battle: 'yuBare/battle' },
  yuUmb: { field: 'yuUmb/field', battle: 'yuUmb/battle' },
  yuGo: { field: 'yuGo/field', battle: 'yuUmb/battle' },
  yuPails: { field: 'yuPails/field', busy: 'yuPails/busy' },
  yuPailsFull: { field: 'yuPailsFull/field', busy: 'yuPails/busy' },
  maPaper: { field: 'maPaper/field' },
  ...Object.fromEntries(['bo', 'cai', 'cheng', 'ding', 'dou', 'fang', 'he', 'luo', 'xu'].map((who) => [`${who}Lamp`, { field: `${who}Lamp/field` }])),
  mom: { field: 'momDay/field', busy: 'momDay/busy', lamp: 'mom/field' },
}

/** 比武的樣子對應哪個動作；自己沒有前面那個就用後面的。 */
const BOUT: Partial<Record<BodyStance, string[]>> = {
  idle: ['idle'], step: ['tell-attack'], windup: ['tell-charge'], press: ['tell-heavy'], open: ['open'], strike: ['attack'], guard: ['tell-brace', 'guard'], down: ['down'], sit: ['down'], burst: ['strike', 'attack'], breathe: ['breathe', 'idle'],
}
/** 走路圖每格的毫秒是照這個速度畫的（格／秒）。 */
const PACE = 4.2
/** 蹲著時往地裡沉幾像素，腳被草蓋住。 */
const CROUCH = 6
/** 燈籠舉高時往上幾像素。 */
const RAISE = 9
/** 受光最多到原色的幾倍。 */
const BRIGHTEST = 1.25
/** 燈往後提去照路時，提燈的人自己離光遠了：補一點燈色，臉才不會發白發青。 */
const [WHITE, WARM] = [new THREE.Color('#ffffff'), new THREE.Color('#ffa860')]
const GLOW = 0.42
/** 挨一下以後，痛的樣子停多久。 */
const HURT = 0.34
/** 受光照向上偏的面算，立牌才不會因為正對鏡頭而整片發暗。 */
const NORMAL = [-0.1, 0.75, 0.65]

type Loaded = Record<keyof Sheets, { atlas: Atlas | null } | null>
function loadSheets({ field, battle, busy, lamp }: Sheets): Loaded {
  const load = (name?: string) => (name ? loadAtlas(name) : null)
  return { field: load(field), battle: load(battle), busy: load(busy), lamp: load(lamp) }
}
/** 先載好待會要換的造型。 */
export const preloadLook = (look: string): void => { loadSheets(PEOPLE[look]) }

type Row = 'front' | 'back' | 'right' | 'left'
const plane = () => {
  const g = new THREE.PlaneGeometry(1, 1)
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 2, 3].flatMap(() => NORMAL), 3))
  return g
}

/** 像素立牌的人：照朝向與姿勢換圖，永遠直直站著面對鏡頭。 */
export class Person implements CharacterView {
  readonly object = new THREE.Group()
  stance: BodyStance = 'carry'
  speed = 0
  waving = false
  light = 0.1
  private sheets: Loaded
  private readonly own: Loaded
  private look: string | undefined
  private next: Loaded | null = null
  /** 立牌。腳底在原點，傾斜繞著腳底。 */
  private readonly card = new THREE.Group()
  private readonly body: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshLambertMaterial>
  private readonly ghost: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null = null
  private readonly lantern: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>
  private readonly shade: THREE.Mesh
  /** 每張圖集自己的一份貼圖設定：各人停在不同的格子。 */
  private readonly maps = new Map<Atlas, THREE.Texture>()
  private readonly flash = { value: 0 }
  private row: Row = 'front'
  private side: 'right' | 'left' = 'right'
  private angle = 0
  private clip: Clip | null = null
  private t = 0
  private last: BodyStance = 'carry'
  /** 出手之前擺的是哪個架勢：壓過來的那一下是重擊。 */
  private heavy = false
  private hurt = 0
  private lamp: LampState = { lit: false, up: false, back: false, sway: 0 }
  private raised = 0
  private swing = 0
  private warm = 0

  constructor(def: CharacterDef, sheets: Sheets, silhouette: boolean) {
    this.sheets = this.own = loadSheets(sheets)
    const material = new THREE.MeshLambertMaterial({ alphaTest: 0.5, shadowSide: THREE.DoubleSide, emissive: '#ffffff' })
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uFlash = this.flash
      // 站在燈籠旁邊也不會被照到發白：最亮就是原本的顏色再亮一點，色溫留著
      shader.fragmentShader = `uniform float uFlash;\n${shader.fragmentShader.replace('#include <opaque_fragment>', `
        vec3 lit = outgoingLight / max(diffuseColor.rgb, vec3(0.004));
        outgoingLight *= min(1.0, ${BRIGHTEST.toFixed(2)} / max(max(lit.r, max(lit.g, lit.b)), 0.001));
        outgoingLight = mix(outgoingLight, vec3(1.0), uFlash);
        #include <opaque_fragment>`)}`
    }
    this.body = new THREE.Mesh(plane(), material)
    this.body.castShadow = true
    this.body.renderOrder = 3
    this.lantern = new THREE.Mesh(plane().translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ map: pixelTexture('characters/lantern.png'), alphaTest: 0.5, fog: false }))
    this.lantern.scale.set(14 / PPU, 19 / PPU, 1)
    this.lantern.renderOrder = 3
    this.card.add(this.body, this.lantern)
    if (silhouette) {
      // 看得見的地方先記下來，剪影才不會疊在自己的燈籠上
      for (const m of [material, this.lantern.material]) Object.assign(m, { stencilWrite: true, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp })
      // 被樹或房子擋住時顯示剪影，玩家永遠找得到自己
      this.ghost = new THREE.Mesh(this.body.geometry, new THREE.MeshBasicMaterial({ alphaTest: 0.5, transparent: true, opacity: 0.4, depthFunc: THREE.GreaterDepth, depthWrite: false, stencilWrite: true, stencilFunc: THREE.EqualStencilFunc, stencilRef: 0 }))
      this.ghost.renderOrder = 4
      this.card.add(this.ghost)
    }
    this.shade = new THREE.Mesh(new THREE.CircleGeometry(def.appearance.size[0] * 0.55, 18).rotateX(-Math.PI / 2).scale(1, 1, 0.55), new THREE.MeshBasicMaterial({ color: '#0b1412', transparent: true, opacity: 0.3, depthWrite: false }))
    this.shade.position.y = 0.05
    this.shade.renderOrder = 1
    this.card.visible = false
    this.object.add(this.card, this.shade)
    // 圖的四周是空的，點得到的範圍照身材另外算
    const [w, h] = def.appearance.size
    const touch = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.3).translate(0, h / 2, 0), new THREE.MeshBasicMaterial())
    touch.visible = false
    this.object.add(touch)
    for (const m of [this.body, this.lantern, this.shade, ...(this.ghost ? [this.ghost] : [])]) m.raycast = () => {}
  }

  lampAt(target: THREE.Vector3): THREE.Vector3 {
    return this.lantern.localToWorld(target.set(0, -0.5, 0.15))
  }

  setLamp(lamp: LampState, dt: number): void {
    if (lamp.sway !== this.lamp.sway) this.swing = 1.1
    this.lamp = lamp
    this.swing = Math.max(0, this.swing - dt)
    this.raised += ((lamp.up ? 1 : 0) - this.raised) * (1 - Math.exp(-9 * dt))
  }

  wear(look: string | undefined): void {
    if (look === this.look) return
    this.look = look
    this.next = look ? loadSheets(PEOPLE[look]) : this.own
  }

  setColor(): void {}

  pose(scaleX = 1, scaleY = 1, flash = 0): void {
    this.object.scale.set(scaleX, scaleY, 1)
    this.glow(flash)
  }

  glow(flash: number): void {
    if (flash > 0.3 && this.flash.value <= 0.3) this.hurt = HURT
    this.flash.value = flash * 0.75
  }

  face(angle: number): void {
    this.angle = angle
    const [x, z] = [Math.sin(angle), Math.cos(angle)]
    if (Math.abs(x) > 0.2) this.side = x > 0 ? 'right' : 'left'
    // 斜著走時留在原來的方向，不會在兩張圖之間跳
    const now = { front: z, back: -z, right: x, left: -x }
    const best = (Object.keys(now) as Row[]).reduce((a, b) => (now[b] > now[a] ? b : a))
    if (now[best] > now[this.row] + 0.18) this.row = best
  }

  update(dt: number, time: number, talking: boolean): void {
    this.warm += ((this.lamp.lit && this.lamp.back ? 1 : 0) - this.warm) * (1 - Math.exp(-6 * dt))
    this.body.material.emissive.lerpColors(WHITE, WARM, this.warm)
    this.body.material.emissiveIntensity = this.light + GLOW * this.warm
    this.hurt = Math.max(0, this.hurt - dt)
    if (this.stance !== this.last) {
      if (this.stance === 'strike') this.heavy = this.last === 'press'
      this.last = this.stance
    }
    if (this.next?.field?.atlas && (!this.next.battle || this.next.battle.atlas)) { this.sheets = this.next; this.next = null }
    const { atlas, clip, row } = this.pick()
    this.card.visible = this.shade.visible = !!atlas
    if (!atlas || !clip) return
    if (clip !== this.clip) { this.clip = clip; this.t = 0 }
    const walking = clip === atlas.clips.walk
    this.t += dt * 1000 * (walking ? Math.min(1.8, Math.max(0.55, this.speed / PACE)) : 1)
    const col = this.stance === 'sit' ? clip.cols.at(-1)! : this.stance === 'open' && !this.hurt ? clip.cols[0] : frame(clip, this.t)
    this.show(atlas, row in atlas.rows ? row : (Object.keys(atlas.rows)[0] as Row), col)
    this.place(atlas, row, col)
    // 說話時一上一下；揮手的人整個跳起來
    const hop = this.waving ? Math.abs(Math.sin(time * 9)) * 6 : talking && !walking ? (Math.sin(time * 15) > 0 ? 1 : 0) : 0
    this.card.position.y = (Math.round(hop) - (this.stance === 'crouch' ? CROUCH : 0)) / PPU
    const lean = this.stance === 'bow' ? 0.2 : 0
    this.card.rotation.z = -lean * (this.side === 'right' ? 1 : -1)
  }

  /** 現在該播哪一張圖集的哪個動作。 */
  private pick(): { atlas: Atlas | null; clip?: Clip; row: Row } {
    const { field, battle, busy, lamp } = this.sheets
    if ((this.stance === 'draw' || this.stance === 'pour') && busy?.atlas) return { atlas: busy.atlas, clip: busy.atlas.clips[this.stance], row: this.side }
    // 撿紙只有側面，要撿三次
    if (this.stance === 'busy' && busy?.atlas) return { atlas: busy.atlas, clip: busy.atlas.clips.busy ?? busy.atlas.clips.pick3, row: 'front' in busy.atlas.rows ? 'front' : this.side }
    const bout = BOUT[this.stance]
    if (bout && battle?.atlas) {
      const { clips } = battle.atlas
      const names = this.hurt && this.stance !== 'guard' && this.stance !== 'strike' && this.stance !== 'down' ? ['hurt'] : this.stance === 'strike' && this.heavy ? ['heavy', ...bout] : bout
      return { atlas: battle.atlas, clip: clips[names.find((n) => clips[n]) ?? 'idle'], row: this.side }
    }
    const atlas = (this.lamp.lit && lamp ? lamp : field)!.atlas
    return { atlas, clip: atlas?.clips[this.speed > 0.1 ? 'walk' : 'stand'], row: atlas && !(this.row in atlas.rows) ? this.side : this.row }
  }

  /** 換成圖集裡的這一格。 */
  private show(atlas: Atlas, row: Row, col: number): void {
    let map = this.maps.get(atlas)
    const { width, height } = atlas.texture.image as HTMLImageElement
    const [w, h] = atlas.cell
    if (!map) {
      map = atlas.texture.clone()
      map.repeat.set(w / width, h / height)
      map.needsUpdate = true
      this.maps.set(atlas, map)
    }
    map.offset.set((col * w) / width, 1 - ((atlas.rows[row] + 1) * h) / height)
    const { material } = this.body
    if (material.map === map) return
    const first = !material.map
    material.map = material.emissiveMap = map
    if (first) material.needsUpdate = true
    for (const m of [this.body, this.ghost]) {
      if (!m) continue
      m.scale.set(w / PPU, h / PPU, 1)
      m.position.set((w / 2 - atlas.anchor[0]) / PPU, (atlas.anchor[1] - h / 2) / PPU, 0)
    }
    if (!this.ghost) return
    this.ghost.material.map = map
    if (first) this.ghost.material.needsUpdate = true
  }

  /** 燈籠掛在手上。 */
  private place(atlas: Atlas, row: Row, col: number): void {
    const spots = atlas.lamp?.[row]
    this.lantern.visible = this.lamp.lit && !!spots
    if (!spots) return
    const [x, y] = spots[Math.min(col, spots.length - 1)]
    this.lantern.position.set((x - atlas.anchor[0]) / PPU, (atlas.anchor[1] - y + Math.round(this.raised * RAISE)) / PPU, 0.04)
    this.lantern.rotation.z = Math.sin(this.swing * 11) * 0.55 * this.swing + (this.lamp.back ? 0.25 * Math.sin(this.angle || 1) : 0)
  }

  dispose(): void {
    for (const map of this.maps.values()) map.dispose()
    this.object.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      o.geometry.dispose()
      ;(o.material as THREE.Material).dispose()
    })
  }
}

/** 播到第 ms 毫秒是哪一欄。只播一次的停在最後一格。 */
function frame({ cols, ms, loop }: Clip, t: number): number {
  const total = ms.reduce((a, b) => a + b, 0)
  let left = loop ? t % total : Math.min(t, total - 1)
  for (let i = 0; i < cols.length; i++) {
    if (left < ms[i]) return cols[i]
    left -= ms[i]
  }
  return cols.at(-1)!
}

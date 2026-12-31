import * as THREE from 'three'
import type { GameMap, PlacedProp, PropKind, Tone } from '../content/maps/index.ts'
import { hash2 } from '../core/index.ts'
import { createHorizon } from './backdrop.ts'
import { createParticles } from './particles.ts'
import { PPU, toTexture } from './pixel.ts'
import { SPRITES } from './sprites.ts'
import { type StructureKit, STRUCTURES } from './structures.ts'
import { buildTerrain, SKIRT } from './terrain.ts'
import { createGroundTextures, type GroundKey } from './textures.ts'
import type { SeasonTheme } from './theme.ts'
import { themeFor } from './tones.ts'
import type { Mats } from './town/build.ts'
import { buildScenery } from './town/scenery.ts'
import type { SeeThrough } from './town/see-through.ts'

const MAX_LIGHTS = 6
/** 四季的霧。 */
const FOG: [number, number] = [27, 50]

/** 一張地圖的全部 3D 內容；換地圖時整個 dispose。 */
export class WorldView {
  readonly scene = new THREE.Scene()
  readonly theme: SeasonTheme
  readonly ground: THREE.Group
  private readonly map: GameMap
  private readonly sun: THREE.DirectionalLight
  private readonly time = { value: 0 }
  private readonly kit: StructureKit
  private readonly lights: THREE.PointLight[] = []
  private readonly textures: Record<GroundKey, THREE.Texture>
  private readonly markers: THREE.Mesh<THREE.OctahedronGeometry, THREE.MeshBasicMaterial>[] = []
  /** 景點標記與出口光柱，戰鬥時隱藏。 */
  readonly guides = new THREE.Group()
  private beams: THREE.Object3D[] = []
  private ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial> | null = null
  private readonly particles: ReturnType<typeof createParticles>
  /** 是不是照新比例做的城鎮：鏡頭、霧、陰影範圍都不同。 */
  readonly town: boolean
  readonly fogRange: [near: number, far: number]
  /** 城鎮共用的材質，劇情小物也用這一套。 */
  readonly materials: Mats | null = null
  /** 這個時刻人自己要發多少光。 */
  readonly peopleLight: number
  /** 提在手上的燈籠。數量固定，沒有人提燈時亮度是 0。 */
  private readonly lantern = new THREE.PointLight('#ff9f4a', 0, 14, 1)
  private readonly beacons: { material: THREE.Material & { opacity: number }; opacity: number; at: THREE.Vector3 }[] = []
  /** 陰影相機一次走幾格；手機走大步一點，才不用一直重畫影子。 */
  private sunStep = 1
  /** 陰影相機換了位置，影子要重畫。 */
  sunMoved = true
  private readonly horizon: THREE.Group | null = null
  private readonly seeThrough: SeeThrough | null = null

  constructor(map: GameMap, tone: Tone = 'qing') {
    this.map = map
    this.theme = themeFor(map.recipe, tone)
    this.peopleLight = this.theme.people ?? 0.12
    this.town = map.recipe.season === 'wuling'
    this.fogRange = this.theme.fogRange ?? FOG
    const { theme, scene } = this
    scene.background = new THREE.Color(theme.fog)
    scene.fog = new THREE.Fog(theme.fog, ...this.fogRange)
    if (theme.sky) scene.add(this.horizon = createHorizon(theme.sky))

    this.sun = new THREE.DirectionalLight(theme.sun.color, theme.sun.intensity)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(2048, 2048)
    this.sun.shadow.bias = -0.0006
    this.sun.shadow.normalBias = 0.03
    const cam = this.sun.shadow.camera
    // 低角度的鏡頭看得比較遠，影子要多畫一段
    cam.left = cam.bottom = this.town ? -26 : -20
    cam.right = cam.top = this.town ? 26 : 20
    cam.near = 1
    cam.far = 90
    scene.add(this.sun, this.sun.target, new THREE.HemisphereLight(theme.hemi.sky, theme.hemi.ground, theme.hemi.intensity))

    this.textures = createGroundTextures(theme, map.recipe.season === 'winter', this.town)
    const materials = this.createMaterials()
    this.ground = buildTerrain(map, materials)
    scene.add(this.ground)

    this.kit = { theme, ground: materials, tickers: [], lamps: [] }
    if (this.town) {
      const { object, materials: mats, lamps, beacons, seeThrough } = buildScenery(map, theme.lamps > 0)
      this.materials = mats
      this.seeThrough = seeThrough
      this.kit.lamps.push(...lamps)
      scene.add(object)
      object.updateMatrixWorld(true)
      for (const o of beacons) {
        const { material } = o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
        this.beacons.push({ material, opacity: material.opacity, at: o.getWorldPosition(new THREE.Vector3()) })
      }
    } else {
      this.addProps()
      this.addMarkers()
    }
    // 燈籠另外佔一盞，全部加起來不超過六盞
    if (this.town) scene.add(this.lantern)
    for (let i = 0; i < Math.min(MAX_LIGHTS - (this.town ? 1 : 0), this.kit.lamps.length); i++) {
      const light = new THREE.PointLight('#ffffff', 0, 7, 1.6)
      this.lights.push(light)
      scene.add(light)
    }
    this.particles = createParticles(theme)
    scene.add(this.particles.object)
  }

  private createMaterials(): Record<GroundKey, THREE.Material> {
    const t = this.textures
    const std = (map: THREE.Texture) => new THREE.MeshLambertMaterial({ map, vertexColors: true })
    const water = new THREE.MeshPhongMaterial({ map: t.water, transparent: true, opacity: 0.88, shininess: 90, specular: this.theme.sun.color, depthWrite: false })
    water.onBeforeCompile = (s) => {
      s.uniforms.uTime = this.time
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        // 以像素格為單位位移，水波移動時仍保持像素感
        .replace('#include <map_fragment>', `
          vec2 wuv = floor(vMapUv * 96.0) / 96.0;
          vec2 off = vec2(sin(uTime * 0.7 + wuv.y * 25.13) * 0.012 + uTime * 0.006, uTime * 0.012);
          vec4 wa = texture2D(map, wuv + floor(off * 96.0) / 96.0);
          vec4 wb = texture2D(map, wuv * 1.0 + floor(vec2(-off.y, off.x) * 96.0) / 96.0 + 0.37);
          diffuseColor *= max(wa, wb);`)
    }
    const cutout = (map: THREE.Texture) => new THREE.MeshLambertMaterial({ map, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide })
    return {
      grass: std(t.grass), path: std(t.path), soil: std(t.soil), sand: std(t.sand), stone: std(t.stone), ice: std(t.ice),
      wood: std(t.wood), cliff: std(t.cliff), roof: std(t.roof), plaster: std(t.plaster), water,
      fringe: cutout(t.fringe), foam: cutout(t.foam),
    }
  }

  private addProps(): void {
    const groups = new Map<string, PlacedProp[]>()
    const queue = (p: PlacedProp) => {
      const variant = Math.floor(hash2(p.x, p.z, 17) * SPRITES[p.kind]!.variants)
      const key = `${p.kind}:${variant}`
      groups.set(key, [...(groups.get(key) ?? []), p])
    }
    for (const p of [...this.map.props, ...this.skirtProps()]) {
      const build = STRUCTURES[p.kind]
      if (!build) { queue(p); continue }
      const lampStart = this.kit.lamps.length
      const obj = build(this.kit)
      obj.position.set(p.x, this.map.heightAt(p.x + 0.5, p.z + 0.5), p.z)
      obj.scale.setScalar(p.scale)
      obj.traverse((o) => { if (o instanceof THREE.Mesh) whiteVertexColors(o.geometry) })
      for (const lamp of this.kit.lamps.slice(lampStart)) lamp.pos.multiplyScalar(p.scale).add(obj.position)
      this.scene.add(obj)
    }
    for (const [key, props] of groups) {
      const [kind, variant] = key.split(':') as [PropKind, string]
      this.scene.add(this.spriteBatch(kind, Number(variant), props))
    }
  }

  /** 同種同變體合併為一次 draw call。 */
  private spriteBatch(kind: PropKind, variant: number, props: PlacedProp[]): THREE.InstancedMesh {
    const def = SPRITES[kind]!
    const canvas = def.paint(this.theme, variant)
    const geo = new THREE.PlaneGeometry(canvas.width / PPU, canvas.height / PPU)
    geo.translate(0, canvas.height / PPU / 2, 0)
    // 立牌法線朝斜上，受光才會與地面一致
    const n = geo.attributes.normal
    for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 0.8, 0.6)
    const mat = new THREE.MeshLambertMaterial({ map: toTexture(canvas), alphaTest: 0.5 })
    mat.onBeforeCompile = (s) => {
      s.uniforms.uTime = this.time
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `
        #include <begin_vertex>
        float phase = instanceMatrix[3].x * 0.6 + instanceMatrix[3].z * 0.9;
        transformed.x += (sin(uTime * 1.5 + phase) + 0.4 * sin(uTime * 3.7 + phase * 2.0)) * ${def.sway.toFixed(3)} * uv.y * uv.y;`)
    }
    mat.customProgramCacheKey = () => `sway:${def.sway}`
    const mesh = new THREE.InstancedMesh(geo, mat, props.length)
    const m = new THREE.Matrix4()
    const c = new THREE.Color()
    props.forEach((p, i) => {
      const jx = (hash2(p.x, p.z, 3) - 0.5) * 0.4
      const jz = (hash2(p.x, p.z, 4) - 0.5) * 0.3
      const s = p.scale
      m.makeScale(s, s, s).setPosition(p.x + 0.5 + jx, this.map.heightAt(p.x + 0.5, p.z + 0.5) - 0.02, p.z + 0.5 + jz)
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, c.setScalar(0.88 + hash2(p.x, p.z, 6) * 0.2))
    })
    mat.shadowSide = THREE.DoubleSide // 立牌沒有厚度，預設只畫背面會沒有影子
    mesh.castShadow = true
    mesh.frustumCulled = false
    return mesh
  }

  /** 地圖外圍的裝飾；南側只放矮物件，避免擋住鏡頭。 */
  private skirtProps(): PlacedProp[] {
    const { w, d, recipe } = this.map
    const out: PlacedProp[] = []
    const tall: PropKind[] = recipe.season === 'winter' ? ['pine', 'pine', 'tree'] : ['tree']
    for (let z = -SKIRT; z < d + SKIRT; z++) {
      for (let x = -SKIRT; x < w + SKIRT; x++) {
        if (this.map.inside(x, z)) continue
        const t = this.map.terrain[this.map.idx(Math.min(w - 1, Math.max(0, x)), Math.min(d - 1, Math.max(0, z)))]
        if (t !== 'grass' && t !== 'sand') continue
        const roll = hash2(x, z, recipe.seed)
        const pick = hash2(x, z, recipe.seed + 1)
        if (z >= d) {
          if (roll < 0.25) out.push({ kind: pick < 0.35 ? 'bush' : 'tuft', x, z, scale: 1 })
        } else if (roll < (t === 'sand' ? 0.08 : 0.34)) {
          out.push({ kind: t === 'sand' ? 'palm' : tall[Math.floor(pick * tall.length)], x, z, scale: 0.9 + pick * 0.4 })
        }
      }
    }
    return out
  }

  private addMarkers(): void {
    const { waypoints, exit } = this.map.recipe
    const geo = new THREE.OctahedronGeometry(0.2)
    waypoints.forEach((w, i) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#ffe27a' }))
      const y = this.map.heightAt(w.at[0] + 0.5, w.at[1] + 0.5) + 1.7
      m.position.set(w.at[0] + 0.5, y, w.at[1] + 0.5)
      m.scale.y = 1.5
      this.markers.push(m)
      this.guides.add(m)
      this.kit.tickers.push((t) => {
        m.rotation.y = t * 1.8
        m.position.y = y + Math.sin(t * 2.2 + i) * 0.12
      })
    })
    const portal = new THREE.Group()
    const glow = (r: number, h: number, opacity: number) => new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, h, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: '#8fe9ff', transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
    )
    const inner = glow(0.42, 2.4, 0.22)
    const outer = glow(0.68, 1.3, 0.2)
    inner.position.y = 1.2
    outer.position.y = 0.65
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.75, 24), new THREE.MeshBasicMaterial({ color: '#c8f6ff' }))
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 0.03
    portal.add(inner, outer, ring)
    this.beams = [inner, outer]
    this.ring = ring
    portal.position.set(exit[0] + 0.5, this.map.heightAt(exit[0] + 0.5, exit[1] + 0.5), exit[1] + 0.5)
    this.guides.add(portal)
    this.scene.add(this.guides)
    this.kit.tickers.push((t) => { outer.scale.setScalar(1 + Math.sin(t * 2.5) * 0.08) })
  }

  /** 燈籠照亮周圍。at 是燈籠在哪，null 是沒有人提燈；reach 是照多遠。 */
  setLantern(at: THREE.Vector3 | null, reach: number): void {
    const { lantern } = this
    lantern.intensity = at ? 5 + reach * 2.4 : 0
    if (!at) return
    // 光源離身體遠一點，提燈的人才不會被照成一片白
    lantern.position.set(at.x, at.y + 1.1, at.z + 1.3)
    lantern.distance = 5 + reach * 2.4
  }

  /** 窗裡有沒有點燈。 */
  windows = true

  /** 窗裡的燈：平常跟著霧淡掉；霧往後推的那一幕，離得再遠都看得見。 */
  dimBeacons(camera: THREE.Vector3): void {
    const { near, far } = this.scene.fog as THREE.Fog
    const clear = THREE.MathUtils.smoothstep(far, 52, 70)
    for (const { material, opacity, at } of this.beacons) material.opacity = (this.windows ? 1 : 0) * opacity * Math.max(clear, THREE.MathUtils.clamp((far - at.distanceTo(camera)) / (far - near), 0, 1))
  }

  /** 擋在鏡頭與這個人中間的東西變淡。 */
  clearView(camera: THREE.PerspectiveCamera, feet: THREE.Vector3, height: number, dt: number): void {
    this.seeThrough?.update(camera, feet, height, dt)
  }

  /** 天空與遠山跟著鏡頭走。 */
  setHorizon({ x, y, z }: THREE.Vector3): void {
    this.horizon?.position.set(x, y, z)
  }

  /** 出口未開啟時只剩地上暗淡的圓環。 */
  setPortal(open: boolean): void {
    if (!this.ring) return
    for (const b of this.beams) b.visible = open
    this.ring.material.color.set(open ? '#c8f6ff' : '#5b6470')
  }

  /** size 是影子貼圖的邊長，只在第一次畫之前給才有用。 */
  setShadows(on: boolean, size?: number): void {
    this.sun.castShadow = on
    if (size) this.sunStep = 4
    if (size) this.sun.shadow.mapSize.set(size, size)
  }

  /** 造訪過的景點改成較小的綠色標記，代表可以休息。 */
  markVisited(index: number): void {
    const m = this.markers[index]
    m.material.color.set('#8fe08a')
    m.scale.set(0.65, 1, 0.65)
  }

  update(time: number, focus: THREE.Vector3): void {
    this.time.value = time
    for (const tick of this.kit.tickers) tick(time)
    this.particles.update(time, focus)

    // 陰影相機跟著玩家，並對齊格點以免陰影邊緣游移
    const { sunStep } = this
    const sx = Math.round(focus.x / sunStep) * sunStep
    const sz = Math.round(focus.z / sunStep) * sunStep - (this.town ? 6 : 0)
    if (this.sun.target.position.x !== sx || this.sun.target.position.z !== sz) this.sunMoved = true
    const [dx, dy, dz] = this.theme.sun.dir
    this.sun.target.position.set(sx, 0, sz)
    this.sun.position.set(sx + dx * 32, dy * 32, sz + dz * 32)

    // 光源數量固定（避免重新編譯 shader），只把最近的燈搬過來
    const near = [...this.kit.lamps].sort((a, b) => a.pos.distanceToSquared(focus) - b.pos.distanceToSquared(focus))
    this.lights.forEach((light, i) => {
      const lamp = near[i]
      light.position.copy(lamp.pos)
      light.color.set(lamp.color)
      // 接近切換距離時淡出，避免燈光突然跳動
      const fade = THREE.MathUtils.clamp((15 - lamp.pos.distanceTo(focus)) / 4, 0, 1)
      light.intensity = (this.town && !this.windows ? 0 : 1) * lamp.power * fade * (0.94 + 0.06 * Math.sin(time * 9 + lamp.pos.x))
    })
  }

  dispose(): void {
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.Sprite) {
        o.geometry.dispose()
        for (const m of [o.material].flat() as THREE.MeshLambertMaterial[]) {
          m.map?.dispose()
          m.emissiveMap?.dispose()
          m.dispose()
        }
        if (o instanceof THREE.InstancedMesh) o.dispose()
      }
    })
    this.sun.shadow.map?.dispose()
    for (const t of Object.values(this.textures)) t.dispose()
  }
}

/** 地面材質啟用了頂點色，共用該材質的建物幾何需補上白色。 */
function whiteVertexColors(g: THREE.BufferGeometry): void {
  if (g.attributes.color) return
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3))
}

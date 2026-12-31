import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import type { Settings } from '../core/index.ts'
import { PhonePipeline } from './phone-pipeline.ts'
import { makeRoom } from './room.ts'
import type { WorldView } from './world-view.ts'

/** 鏡頭的擺法。lift 是對準的點離地幾格；far 是霧從幾格外開始、幾格外全白。 */
interface Frame { pitch: number; distance: number; fov: number; lift: number; near: number; far: number }
type Shot = 'field' | 'wide' | 'battle'
type Lens = Omit<Frame, 'near' | 'far'>

/** 鏡頭：field 為探索，battle 壓低並拉近，wide 是遠遠看出去。四季與城鎮的比例不同，各有一套。 */
const SEASON: Record<Shot, Lens> = {
  field: { pitch: 37, distance: 25, fov: 28, lift: 0 },
  wide: { pitch: 37, distance: 25, fov: 28, lift: 0 },
  battle: { pitch: 25, distance: 16, fov: 28, lift: 0 },
}
const TOWN: Record<Shot, Lens> = {
  field: { pitch: 16, distance: 30, fov: 28, lift: 1.2 },
  wide: { pitch: 7, distance: 33.8, fov: 30, lift: 3.8 },
  battle: { pitch: 5.2, distance: 27.5, fov: 22, lift: 2.9 },
}
/** 劇情指定的鏡頭，沒寫的部分照平常走路。look 是固定對準的地面。 */
export interface Direction { shot?: Shot; look?: THREE.Vector3; dist?: number; fog?: [near: number, far: number]; seconds?: number }
/** 劇情指定的鏡頭照 16:9 擺。直的畫面（平板直拿、縮窄的視窗）左右至少要看得到它的八成，不夠就退遠，要看的東西才不會跑出去。 */
const WIDE = 16 / 9
const AT_LEAST = 0.8
/** 手機比 16:9 更寬又小：左右看得到的和電腦一樣多，多出來的寬度拿來拉近，最多到這麼近，人才不會太小。 */
const CLOSEST = 0.78
const VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'

/** 移軸模糊：畫面中央水平帶清晰，上下漸糊，形成微縮模型感。 */
const TiltShift = {
  uniforms: { tDiffuse: { value: null }, uStep: { value: new THREE.Vector2() }, uFocus: { value: 0.47 } },
  vertexShader: VERTEX,
  fragmentShader: `
    varying vec2 vUv; uniform sampler2D tDiffuse; uniform vec2 uStep; uniform float uFocus;
    void main() {
      float r = smoothstep(0.17, 0.55, abs(vUv.y - uFocus));
      vec4 sum = vec4(0.0); float total = 0.0;
      for (int i = -5; i <= 5; i++) {
        float w = exp(-float(i * i) / 12.0);
        sum += texture2D(tDiffuse, vUv + uStep * float(i) * r) * w;
        total += w;
      }
      gl_FragColor = sum / total;
    }`,
}

/** 調色。電腦自己一道，手機併進最後一道。 */
const GRADE_DECLARE = 'uniform vec3 uTint, uBlack, uWhite; uniform float uSat, uContrast, uVignette, uKeep;'
const GRADE_BODY = `
      c *= uTint;
      // 燈火與藍衣不跟著變灰
      float warm = smoothstep(0.1, 0.34, c.r - c.b);
      float blue = smoothstep(0.03, 0.12, c.b - max(c.r, c.g * 0.98));
      float sat = mix(uSat, max(uSat, 0.98), max(warm, blue) * uKeep);
      c = mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, sat);
      c = (c - 0.5) * uContrast + 0.5;
      c = uBlack + clamp(c, 0.0, 1.0) * (uWhite - uBlack);
      vec2 q = vUv - 0.5;
      c *= 1.0 - uVignette * smoothstep(0.25, 0.85, length(q * vec2(1.1, 1.0)));
`
const Grade = {
  uniforms: { tDiffuse: { value: null }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uSat: { value: 1 }, uContrast: { value: 1 }, uVignette: { value: 0.3 }, uBlack: { value: new THREE.Vector3() }, uWhite: { value: new THREE.Vector3(1, 1, 1) }, uKeep: { value: 0 } },
  vertexShader: VERTEX,
  fragmentShader: `
    varying vec2 vUv; uniform sampler2D tDiffuse; ${GRADE_DECLARE}
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      ${GRADE_BODY}
      gl_FragColor = vec4(c, 1.0);
    }`,
}

/** 後製成本隨像素數上升，各畫質限制解析度倍率。 */
const QUALITY = {
  high: { pixelRatio: 1.5, samples: 4, bloom: true, shadows: true },
  medium: { pixelRatio: 1, samples: 4, bloom: true, shadows: true },
  low: { pixelRatio: 0.75, samples: 0, bloom: false, shadows: false },
}
/** 手機的畫面小、點又密：同樣的畫質可以畫細一點，總點數還是比電腦少。 */
const PHONE_RATIO = { high: 2.25, medium: 1.5, low: 1 }
/**
 * 手機的影子平常留著上一張：人腳下另有一塊陰影，房子與樹不會動。鏡頭走遠、或隔這麼多格才重畫一次。
 * 低畫質也不關掉影子：開關影子會讓所有材質的著色程式當場重編，手機會整個停住。
 */
const PHONE_SHADOW_EVERY = 90
const PHONE_SHADOW_SIZE = 1024

/** 渲染器、鏡頭與後製鏈。 */
export class Stage {
  readonly renderer: THREE.WebGLRenderer
  readonly camera = new THREE.PerspectiveCamera(28, 1, 1, 260)
  /** 畫面的 CSS 尺寸。不用 window.innerWidth：手機上它會被過寬的內容撐大。 */
  width = 1
  height = 1
  /** 在手機上。 */
  phone = false
  private readonly container: HTMLElement
  private view: WorldView | null = null
  private quality: Settings['quality'] = 'high'
  private readonly composer: EffectComposer
  private readonly scenePass: RenderPass
  private readonly bloom: UnrealBloomPass
  private readonly blurH = new ShaderPass(TiltShift)
  private readonly blurV = new ShaderPass(TiltShift)
  private readonly grade = new ShaderPass(Grade)
  private shot: Shot = 'field'
  private readonly look = new THREE.Vector3()
  private direction: Direction = {}
  /** 現在的擺法，以及從哪個擺法移過來、移了幾成。 */
  private frame: Frame = { ...SEASON.field, near: 27, far: 50 }
  private from: { frame: Frame; look: THREE.Vector3 } | null = null
  private moved = 0
  /** 畫面往上挪幾成高（負的是往下），讓面板不會蓋住人：目標與現在。 */
  private raised = 0
  private raise = 0
  /** 容器的大小或畫質變了，下次繪製前才換；先換會清掉畫面，閃一下黑。 */
  private stale = false
  private sinceShadow = Infinity
  private pipeline: PhonePipeline | null = null
  /** 出招時推近幾成：目標與現在。 */
  private closing = 0
  private close = 0
  /** 打中時還剩多少震動。 */
  private shaking = 0

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' })
    this.renderer.shadowMap.enabled = true
    this.renderer.toneMapping = THREE.NeutralToneMapping
    container.append(this.renderer.domElement)

    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, stencilBuffer: true })
    this.composer = new EffectComposer(this.renderer, target)
    this.scenePass = new RenderPass(new THREE.Scene(), this.camera)
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.3, 0.5, 0.85)
    for (const pass of [this.scenePass, this.bloom, this.blurH, this.blurV, new OutputPass(), this.grade]) this.composer.addPass(pass)
    this.container = container
    new ResizeObserver(() => { this.stale = true }).observe(container)
    this.resize()
  }

  apply(settings: Settings): void {
    this.quality = settings.quality
    const q = QUALITY[settings.quality]
    this.bloom.enabled = q.bloom
    this.blurH.enabled = this.blurV.enabled = settings.blur === 'on'
    if (this.phone) {
      this.pipeline ??= new PhonePipeline({ uniforms: this.grade.uniforms, declare: GRADE_DECLARE, body: GRADE_BODY }, TiltShift.uniforms.uFocus.value)
      this.pipeline.glow.enabled = q.bloom
      this.pipeline.blur = settings.blur === 'on'
    }
    for (const target of [this.composer.renderTarget1, this.composer.renderTarget2]) {
      if (target.samples === q.samples) continue
      target.samples = q.samples
      target.dispose() // 下次繪製時以新的取樣數重建
    }
    this.view?.setShadows(this.phone || q.shadows)
    this.stale = true
  }

  private resize(): void {
    const { container } = this
    this.stale = false
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.phone ? PHONE_RATIO[this.quality] : QUALITY[this.quality].pixelRatio))
    const w = (this.width = Math.max(1, container.clientWidth))
    const h = (this.height = Math.max(1, container.clientHeight))
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    const strength = 1.05 / 900
    this.blurH.uniforms.uStep.value.set((strength * h) / w, 0)
    this.blurV.uniforms.uStep.value.set(0, strength)
    if (this.pipeline) {
      const { x, y } = this.renderer.getDrawingBufferSize(new THREE.Vector2())
      this.pipeline.setSize(x, y, { x: (strength * h) / w, y: strength })
      return
    }
    this.composer.setPixelRatio(this.renderer.getPixelRatio())
    this.composer.setSize(w, h)
  }

  setView(view: WorldView): void {
    this.view = view
    view.setShadows(this.phone || QUALITY[this.quality].shadows, this.phone ? PHONE_SHADOW_SIZE : undefined)
    this.sinceShadow = Infinity
    const { grade, bloom } = view.theme
    this.scenePass.scene = view.scene
    for (const glow of [this.bloom, this.pipeline?.glow]) if (glow) Object.assign(glow, { strength: bloom.strength, threshold: bloom.threshold })
    const tint = new THREE.Color().setStyle(grade.tint, THREE.LinearSRGBColorSpace)
    this.grade.uniforms.uTint.value.set(tint.r, tint.g, tint.b)
    this.grade.uniforms.uSat.value = grade.saturation
    this.grade.uniforms.uContrast.value = grade.contrast
    this.grade.uniforms.uVignette.value = grade.vignette
    for (const [uniform, hex, plain] of [['uBlack', grade.black, 0], ['uWhite', grade.white, 1]] as const) {
      const c = hex ? new THREE.Color().setStyle(hex, THREE.LinearSRGBColorSpace) : null
      this.grade.uniforms[uniform].value.set(c?.r ?? plain, c?.g ?? plain, c?.b ?? plain)
    }
    this.grade.uniforms.uKeep.value = grade.black ? 1 : 0
  }

  setShot(shot: 'field' | 'battle'): void {
    this.shot = shot
  }

  /** 換成劇情指定的鏡頭，花 seconds 秒移過去；null 是回到平常。 */
  direct(direction: Direction | null): void {
    this.direction = direction ?? { seconds: 0 }
    this.from = this.direction.seconds ? { frame: this.frame, look: this.look.clone() } : null
    this.moved = 0
  }

  private get goal(): Frame {
    const { direction, view } = this
    const lens = (view?.town ? TOWN : SEASON)[direction.shot ?? this.shot]
    // 直的畫面放寬視角，否則左右看不到路；還是不夠就退遠
    const { aspect } = this.camera
    const upright = aspect < 1
    const fov = upright ? lens.fov * 1.43 : lens.fov
    const wanted = direction.dist ?? (upright && this.shot === 'battle' ? lens.distance * 1.35 : lens.distance)
    const across = (degrees: number, ratio: number) => Math.tan(THREE.MathUtils.degToRad(degrees / 2)) * ratio
    const staged = direction.look ?? direction.dist
    const tight = this.phone ? Math.max(CLOSEST, Math.min(1, WIDE / aspect)) : 1
    const distance = tight * (upright && staged ? Math.max(wanted, (wanted * AT_LEAST * across(lens.fov, WIDE)) / across(fov, aspect)) : wanted)
    // 鏡頭拉近幾格，霧也近幾格，遠處才不會露出地面的邊
    const closer = direction.dist ? lens.distance - direction.dist : 0
    const [near, far] = (direction.fog ?? (view?.fogRange ?? [27, 50]).map((d) => d - closer)).map((d) => d + distance - wanted)
    // 拉近時對準的點也放低，人才留在畫面裡
    const lift = tight * (direction.dist ? lens.lift * (direction.dist / lens.distance) : lens.lift)
    return { ...lens, lift, fov, distance, near, far }
  }

  /** 鏡頭推近幾成：0 是平常，比武時近一點，寫招名時再近。 */
  closeUp(amount: number): void {
    this.closing = amount
  }

  /** 打中時震一下。不想看動態的人不震。 */
  jolt(power: number): void {
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) this.shaking = power
  }

  /** 平滑跟隨；snap 用於換地圖時直接就位。 */
  follow(target: THREE.Vector3, dt: number, snap = false): void {
    const { goal, from, look, direction } = this
    const aim = direction.look ?? target
    this.close = snap ? this.closing : THREE.MathUtils.lerp(this.close, this.closing, 1 - Math.exp(-9 * dt))
    this.shaking = snap ? 0 : this.shaking * Math.exp(-11 * dt)
    if (snap) this.from = null
    // 讓開要快；對話一段接一段，回去慢一點才不會一直上下晃
    this.raise = snap ? this.raised : THREE.MathUtils.lerp(this.raise, this.raised, 1 - Math.exp((Math.abs(this.raised) > Math.abs(this.raise) ? -8 : -2.2) * dt))
    if (from && !snap) {
      this.moved = Math.min(1, this.moved + dt / direction.seconds!)
      const k = THREE.MathUtils.smoothstep(this.moved, 0, 1)
      this.frame = Object.fromEntries((Object.keys(goal) as (keyof Frame)[]).map((key) => [key, THREE.MathUtils.lerp(from.frame[key], goal[key], k)])) as unknown as Frame
      look.lerpVectors(from.look, aim, k)
      if (this.moved === 1) this.from = null
    } else {
      this.frame = goal
      if (snap || direction.look) look.copy(aim)
      else look.lerp(aim, 1 - Math.exp(-6 * dt))
    }
    this.place()
  }

  /** 面板只讓出畫面的第 top 到 bottom 個像素；鏡頭往上或往下讓，people（每個人的腳與頭）才會整個露出來。null 是沒有面板。 */
  keepWithin(room: { top: number; bottom: number } | null, people: { feet: THREE.Vector3; head: THREE.Vector3 }[]): void {
    const y = (at: THREE.Vector3) => (1 - at.clone().project(this.camera).y) / 2 + this.raise
    this.raised = room ? makeRoom(room, this.height, people.map(({ feet, head }) => ({ feet: y(feet), head: y(head) }))) : 0
  }

  private place(): void {
    const { camera, look, frame, view } = this
    const pitch = THREE.MathUtils.degToRad(frame.pitch)
    const near = 1 - 0.16 * this.close
    const y = look.y + frame.lift * near
    const distance = frame.distance * near
    camera.position.set(look.x, y + Math.sin(pitch) * distance, look.z + Math.cos(pitch) * distance)
    camera.lookAt(look.x, y, look.z)
    if (this.shaking > 0.004) {
      camera.position.x += (Math.random() - 0.5) * this.shaking
      camera.position.y += (Math.random() - 0.5) * this.shaking
    }
    if (camera.fov !== frame.fov) {
      camera.fov = frame.fov
      camera.updateProjectionMatrix()
    }
    if (Math.abs(this.raise) > 0.002) camera.setViewOffset(this.width, this.height, 0, this.raise * this.height, this.width, this.height)
    else if (camera.view?.enabled) camera.clearViewOffset()
    if (!view) return
    const fog = view.scene.fog as THREE.Fog
    fog.near = frame.near
    fog.far = frame.far
    view.setHorizon(look)
    view.dimBeacons(camera.position)
  }

  /** 手機把畫面的記憶體收走了，還沒還回來。 */
  get lost(): boolean {
    return this.renderer.getContext().isContextLost()
  }

  render(dt: number): void {
    if (this.stale) this.resize()
    const { pipeline, view, renderer } = this
    if (!pipeline || !view) { this.composer.render(dt); return }
    const { shadowMap } = renderer
    shadowMap.autoUpdate = false
    if (view.sunMoved || ++this.sinceShadow > PHONE_SHADOW_EVERY) {
      view.sunMoved = false
      this.sinceShadow = 0
      shadowMap.needsUpdate = true
    }
    pipeline.render(renderer, view.scene, this.camera)
  }
}

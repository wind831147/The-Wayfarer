import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import type { Settings } from '../core/settings.ts'
import type { WorldView } from './world-view.ts'

/** 鏡頭：field 為探索，battle 壓低並拉近。 */
const SHOTS = {
  field: { pitch: THREE.MathUtils.degToRad(37), distance: 25 },
  battle: { pitch: THREE.MathUtils.degToRad(25), distance: 16 },
}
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

const Grade = {
  uniforms: { tDiffuse: { value: null }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uSat: { value: 1 }, uContrast: { value: 1 }, uVignette: { value: 0.3 } },
  vertexShader: VERTEX,
  fragmentShader: `
    varying vec2 vUv; uniform sampler2D tDiffuse; uniform vec3 uTint; uniform float uSat, uContrast, uVignette;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb * uTint;
      c = mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, uSat);
      c = (c - 0.5) * uContrast + 0.5;
      vec2 q = vUv - 0.5;
      c *= 1.0 - uVignette * smoothstep(0.25, 0.85, length(q * vec2(1.1, 1.0)));
      gl_FragColor = vec4(c, 1.0);
    }`,
}

/** 後製成本隨像素數上升，各畫質限制解析度倍率。 */
const QUALITY = {
  high: { pixelRatio: 1.5, samples: 4, bloom: true, shadows: true },
  medium: { pixelRatio: 1, samples: 4, bloom: true, shadows: true },
  low: { pixelRatio: 0.75, samples: 0, bloom: false, shadows: false },
}

/** 渲染器、鏡頭與後製鏈。 */
export class Stage {
  readonly renderer: THREE.WebGLRenderer
  readonly camera = new THREE.PerspectiveCamera(28, 1, 1, 90)
  /** 畫面的 CSS 尺寸。不用 window.innerWidth：手機上它會被過寬的內容撐大。 */
  width = 1
  height = 1
  private readonly container: HTMLElement
  private view: WorldView | null = null
  private quality: Settings['quality'] = 'high'
  private readonly composer: EffectComposer
  private readonly scenePass: RenderPass
  private readonly bloom: UnrealBloomPass
  private readonly blurH = new ShaderPass(TiltShift)
  private readonly blurV = new ShaderPass(TiltShift)
  private readonly grade = new ShaderPass(Grade)
  private shot: keyof typeof SHOTS = 'field'
  private readonly look = new THREE.Vector3()

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' })
    this.renderer.shadowMap.enabled = true
    this.renderer.toneMapping = THREE.NeutralToneMapping
    container.append(this.renderer.domElement)

    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })
    this.composer = new EffectComposer(this.renderer, target)
    this.scenePass = new RenderPass(new THREE.Scene(), this.camera)
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.3, 0.5, 0.85)
    for (const pass of [this.scenePass, this.bloom, this.blurH, this.blurV, new OutputPass(), this.grade]) this.composer.addPass(pass)
    this.container = container
    new ResizeObserver(() => this.resize()).observe(container)
    this.resize()
  }

  apply(settings: Settings): void {
    this.quality = settings.quality
    const q = QUALITY[settings.quality]
    this.bloom.enabled = q.bloom
    this.blurH.enabled = this.blurV.enabled = settings.blur === 'on'
    for (const target of [this.composer.renderTarget1, this.composer.renderTarget2]) {
      if (target.samples === q.samples) continue
      target.samples = q.samples
      target.dispose() // 下次繪製時以新的取樣數重建
    }
    this.view?.setShadows(q.shadows)
    this.resize()
  }

  private resize(): void {
    const { container } = this
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, QUALITY[this.quality].pixelRatio))
    const w = (this.width = Math.max(1, container.clientWidth))
    const h = (this.height = Math.max(1, container.clientHeight))
    this.renderer.setSize(w, h)
    this.composer.setPixelRatio(this.renderer.getPixelRatio())
    this.composer.setSize(w, h)
    this.camera.aspect = w / h
    // 直式螢幕放寬視角，否則左右看不到路
    this.camera.fov = w / h < 1 ? 40 : 28
    this.camera.updateProjectionMatrix()
    const strength = 1.05 / 900
    this.blurH.uniforms.uStep.value.set((strength * h) / w, 0)
    this.blurV.uniforms.uStep.value.set(0, strength)
  }

  setView(view: WorldView): void {
    this.view = view
    view.setShadows(QUALITY[this.quality].shadows)
    const { grade, bloom } = view.theme
    this.scenePass.scene = view.scene
    this.bloom.strength = bloom.strength
    this.bloom.threshold = bloom.threshold
    const tint = new THREE.Color().setStyle(grade.tint, THREE.LinearSRGBColorSpace)
    this.grade.uniforms.uTint.value.set(tint.r, tint.g, tint.b)
    this.grade.uniforms.uSat.value = grade.saturation
    this.grade.uniforms.uContrast.value = grade.contrast
    this.grade.uniforms.uVignette.value = grade.vignette
  }

  setShot(shot: keyof typeof SHOTS): void {
    this.shot = shot
  }

  /** 平滑跟隨；snap 用於換地圖時直接就位。 */
  follow(target: THREE.Vector3, dt: number, snap = false): void {
    if (snap) this.look.copy(target)
    else this.look.lerp(target, 1 - Math.exp(-6 * dt))
    const { pitch, distance } = SHOTS[this.shot]
    // 直式螢幕較窄，戰鬥時退後才能同時看到雙方
    const d = this.shot === 'battle' && this.width < this.height ? distance * 1.35 : distance
    this.camera.position.set(this.look.x, this.look.y + Math.sin(pitch) * d, this.look.z + Math.cos(pitch) * d)
    this.camera.lookAt(this.look)
  }

  render(dt: number): void {
    this.composer.render(dt)
  }
}

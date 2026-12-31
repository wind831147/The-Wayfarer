import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'

const VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
const [ACROSS, DOWN] = [new THREE.Vector2(1, 0), new THREE.Vector2(0, 1)]
/** 移軸模糊取樣一次。畫面中間本來就不糊，直接拿原圖，省下十次讀取。 */
const BLUR = `
  vec3 soft(sampler2D image, vec2 along) {
    float r = smoothstep(0.17, 0.55, abs(vUv.y - uFocus));
    if (r < 0.01) return pick(image, vUv);
    vec3 sum = vec3(0.0); float total = 0.0;
    for (int i = -5; i <= 5; i++) {
      float w = exp(-float(i * i) / 12.0);
      sum += pick(image, vUv + along * float(i) * r) * w;
      total += w;
    }
    return sum / total;
  }`

/** 泛光只算出要加多少光，不寫回場景那張圖：寫回去會讓多重取樣的大圖整張再搬一次。 */
class Glow extends UnrealBloomPass {
  private readonly quad = new FullScreenQuad()

  bake(renderer: THREE.WebGLRenderer, scene: THREE.Texture): THREE.Texture {
    const draw = (material: THREE.Material, target: THREE.WebGLRenderTarget) => {
      this.quad.material = material
      renderer.setRenderTarget(target)
      this.quad.render(renderer)
    }
    const bright = this.highPassUniforms as Record<string, THREE.IUniform>
    bright.tDiffuse.value = scene
    bright.luminosityThreshold.value = this.threshold
    draw(this.materialHighPassFilter, this.renderTargetBright)
    let from = this.renderTargetBright
    for (let i = 0; i < this.nMips; i++) {
      const { uniforms } = this.separableBlurMaterials[i]
      for (const [direction, target] of [[ACROSS, this.renderTargetsHorizontal[i]], [DOWN, this.renderTargetsVertical[i]]] as const) {
        uniforms.colorTexture.value = from.texture
        uniforms.direction.value = direction
        draw(this.separableBlurMaterials[i], target)
        from = target
      }
    }
    const { uniforms } = this.compositeMaterial
    uniforms.bloomStrength.value = this.strength
    uniforms.bloomRadius.value = this.radius
    uniforms.bloomTintColors.value = this.bloomTintColors
    draw(this.compositeMaterial, this.renderTargetsHorizontal[0])
    return this.renderTargetsHorizontal[0].texture
  }
}

/**
 * 手機用的後製。結果和電腦那一串一樣，但手機最耗電的是把整張畫面搬進搬出記憶體，所以：
 * 只有畫 3D 那一次用多重取樣，後面合成兩道，最後一道直接畫到螢幕上。
 */
export class PhonePipeline {
  readonly glow = new Glow(new THREE.Vector2(1, 1), 0.3, 0.5, 0.85)
  blur = true
  private readonly scene = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2, stencilBuffer: true })
  private readonly half = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false })
  private readonly quad = new FullScreenQuad()
  private readonly across: THREE.ShaderMaterial
  private readonly last: THREE.ShaderMaterial
  private readonly dark = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)

  /** grade 是調色的著色程式與參數，和電腦共用同一份。 */
  constructor(grade: { uniforms: Record<string, THREE.IUniform>; body: string; declare: string }, focus: number) {
    this.dark.needsUpdate = true
    const plain = { depthTest: false, depthWrite: false, vertexShader: VERTEX }
    this.across = new THREE.ShaderMaterial({
      ...plain, toneMapped: false,
      uniforms: { tScene: { value: this.scene.texture }, tGlow: { value: this.dark }, uAlong: { value: new THREE.Vector2() }, uFocus: { value: focus } },
      fragmentShader: `varying vec2 vUv; uniform sampler2D tScene, tGlow; uniform vec2 uAlong; uniform float uFocus;
        vec3 pick(sampler2D image, vec2 at) { return texture2D(image, at).rgb + texture2D(tGlow, at).rgb; }
        ${BLUR}
        void main() { gl_FragColor = vec4(soft(tScene, uAlong), 1.0); }`,
    })
    this.last = new THREE.ShaderMaterial({
      ...plain,
      uniforms: { ...grade.uniforms, tHalf: { value: this.half.texture }, uAlong: { value: new THREE.Vector2() }, uFocus: { value: focus } },
      fragmentShader: `varying vec2 vUv; uniform sampler2D tHalf; uniform vec2 uAlong; uniform float uFocus; ${grade.declare}
        vec3 pick(sampler2D image, vec2 at) { return texture2D(image, at).rgb; }
        ${BLUR}
        void main() {
          gl_FragColor = vec4(soft(tHalf, uAlong), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          vec3 c = gl_FragColor.rgb;
          ${grade.body}
          gl_FragColor = vec4(c, 1.0);
        }`,
    })
  }

  /** w、h 是實際的像素數；step 是模糊一格取樣跨多遠（橫、直）。 */
  setSize(w: number, h: number, step: { x: number; y: number }): void {
    this.scene.setSize(w, h)
    this.half.setSize(w, h)
    this.glow.setSize(w, h)
    this.size = step
  }
  private size = { x: 0, y: 0 }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
    const { across, last, quad, size, blur } = this
    renderer.setRenderTarget(this.scene)
    renderer.render(scene, camera)
    const clears = renderer.autoClear
    renderer.autoClear = false
    across.uniforms.tGlow.value = this.glow.enabled ? this.glow.bake(renderer, this.scene.texture) : this.dark
    across.uniforms.uAlong.value.set(blur ? size.x : 0, 0)
    last.uniforms.uAlong.value.set(0, blur ? size.y : 0)
    for (const [material, target] of [[across, this.half], [last, null]] as const) {
      quad.material = material
      renderer.setRenderTarget(target)
      quad.render(renderer)
    }
    renderer.autoClear = clears
  }
}

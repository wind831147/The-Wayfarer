import * as THREE from 'three'

/** 最多幾棟房子可以各自變淡。0 號留給不會變淡的東西。 */
const HOUSES = 32
/** 變淡以後還留幾成，看得出那裡有房子。 */
const GONE = 0.88
/** 佔掉畫面幾成就開始變淡、到幾成淡完。 */
const [CROWDED, TOO_MUCH] = [0.1, 0.17]

/**
 * 近處的房子、竹葉擋到主角時變淡：整棟一起淡，而不是挖一個洞；其他東西只在主角周圍讓開。
 * 用網點濾掉像素，不必排序，影子也照舊。
 */
export class SeeThrough {
  private readonly fades = new Float32Array(HOUSES)
  /** 主角在畫面上的位置（-1..1）與離鏡頭多遠。 */
  private readonly at = new THREE.Vector3(0, 0, -1)
  private readonly uniforms = { uSeeFades: { value: this.fades }, uSeeAt: { value: this.at }, uSeeAspect: { value: 1 } }
  private readonly houses: THREE.Box3[] = []
  private readonly done = new Set<THREE.Material>()

  /** 登記一棟會整棟變淡的房子。要在擺好位置以後呼叫。 */
  house(object: THREE.Object3D): void {
    const index = this.houses.length + 1
    if (index >= HOUSES) return
    object.updateMatrixWorld(true)
    this.houses.push(new THREE.Box3().setFromObject(object))
    object.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      o.geometry.setAttribute('aHouse', new THREE.Float32BufferAttribute(new Float32Array(o.geometry.attributes.position.count).fill(index), 1))
    })
  }

  /** 讓這個東西用的材質都會讓開。 */
  apply(object: THREE.Object3D): void {
    object.traverse((o) => {
      if (o instanceof THREE.Mesh) for (const m of [o.material].flat() as THREE.Material[]) this.patch(m)
    })
  }

  private patch(material: THREE.Material): void {
    if (this.done.has(material) || !(material instanceof THREE.MeshLambertMaterial)) return
    this.done.add(material)
    material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.uniforms)
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>\nattribute float aHouse; uniform float uSeeFades[${HOUSES}]; varying vec4 vSee; varying float vSeeFade;`)
        .replace('#include <project_vertex>', '#include <project_vertex>\nvSee = gl_Position; vSeeFade = uSeeFades[int(aHouse + 0.5)];')
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec4 vSee; varying float vSeeFade; uniform vec3 uSeeAt; uniform float uSeeAspect;
          float seeDot(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          vec2 seeOff = (vSee.xy / vSee.w - uSeeAt.xy) * vec2(uSeeAspect, 0.85);
          float seeHole = (1.0 - smoothstep(0.2, 0.4, length(seeOff))) * smoothstep(1.6, 3.0, uSeeAt.z - vSee.w);
          float seeClose = 1.0 - smoothstep(9.0, 13.0, vSee.w);
          float seeGone = max(vSeeFade, max(seeHole, seeClose)) * ${GONE};
          if (seeGone > seeDot(gl_FragCoord.xy * 0.5) * 0.25 + seeDot(gl_FragCoord.xy) + 0.03) discard;`)
    }
    material.customProgramCacheKey = () => 'see-through'
  }

  /** hero 是主角的腳邊；height 是他多高。 */
  update(camera: THREE.PerspectiveCamera, hero: THREE.Vector3, height: number, dt: number): void {
    camera.updateMatrixWorld()
    const p = new THREE.Vector4(hero.x, hero.y + height / 2, hero.z, 1).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix)
    this.at.set(p.x / p.w, p.y / p.w, p.w)
    this.uniforms.uSeeAspect.value = camera.aspect
    // 主角身邊的一塊：碰到這裡就算擋到
    const [w, h] = [0.05 + 0.6 / (p.w * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect), (height * 0.6) / (p.w * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)))]
    this.houses.forEach((box, i) => {
      const goal = box.min.z > hero.z - 0.5 ? this.cover(box, camera, w, h) : 0
      const now = this.fades[i + 1]
      this.fades[i + 1] = now + (goal - now) * Math.min(1, dt * 7)
    })
  }

  /** 這棟房子要淡掉幾成：擋到主角就全淡，不然看佔掉多少畫面。 */
  private cover(box: THREE.Box3, camera: THREE.PerspectiveCamera, w: number, h: number): number {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
    for (let i = 0; i < 8; i++) {
      const p = new THREE.Vector4(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z, 1).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix)
      if (p.w < 1) return 1
      x0 = Math.min(x0, p.x / p.w); x1 = Math.max(x1, p.x / p.w)
      y0 = Math.min(y0, p.y / p.w); y1 = Math.max(y1, p.y / p.w)
    }
    const { x, y } = this.at
    if (x0 < x + w && x1 > x - w && y0 < y + h && y1 > y - h) return 1
    const area = (Math.max(0, Math.min(1, x1) - Math.max(-1, x0)) * Math.max(0, Math.min(1, y1) - Math.max(-1, y0))) / 4
    return THREE.MathUtils.smoothstep(area, CROWDED, TOO_MUCH)
  }
}

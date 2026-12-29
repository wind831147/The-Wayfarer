import * as THREE from 'three'
import { createRng } from '../core/random.ts'
import type { SeasonTheme } from './theme.ts'

const BOX = new THREE.Vector3(30, 13, 26)

/** 花瓣、落葉、雪、光塵共用：粒子在跟隨玩家的方盒內循環，全部在 GPU 計算。 */
export function createParticles(theme: SeasonTheme) {
  const { colors, count, size, fall, drift, glow } = theme.particles
  const rng = createRng(77)
  const pos = new Float32Array(count * 3)
  const col = new Float32Array(count * 3)
  const seed = new Float32Array(count)
  const c = new THREE.Color()
  for (let i = 0; i < count; i++) {
    pos.set([rng() * BOX.x, rng() * BOX.y, rng() * BOX.z], i * 3)
    c.set(colors[i % colors.length]).toArray(col, i * 3)
    seed[i] = rng()
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1))
  const uniforms = {
    uTime: { value: 0 }, uFocus: { value: new THREE.Vector3() }, uBox: { value: BOX }, uSize: { value: size },
    uFall: { value: fall }, uDrift: { value: drift }, uGlow: { value: glow ? 1 : 0 }, uPx: { value: 1 },
  }
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute float seed; attribute vec3 color;
      uniform float uTime, uSize, uFall, uDrift, uPx, uGlow; uniform vec3 uFocus, uBox;
      varying vec3 vColor; varying float vAlpha, vSpin;
      void main() {
        vec3 p = position;
        float t = uTime * (0.7 + seed * 0.6);
        p.y -= t * uFall;
        p.x += t * uDrift + sin(uTime * 1.3 + seed * 40.0) * 0.5;
        p.z += cos(uTime * 0.9 + seed * 60.0) * 0.4;
        vec3 origin = uFocus - uBox * vec3(0.5, 0.1, 0.5);
        p = origin + mod(p - origin, uBox);
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = max(1.5, uSize * (0.7 + seed * 0.6) * uPx / -mv.z);
        vColor = color;
        vSpin = sin(uTime * 3.0 + seed * 50.0);
        vAlpha = mix(1.0, 0.35 + 0.65 * abs(sin(uTime * 1.4 + seed * 30.0)), uGlow);
      }`,
    fragmentShader: `
      varying vec3 vColor; varying float vAlpha, vSpin; uniform float uGlow, uFall;
      void main() {
        vec2 q = gl_PointCoord - 0.5;
        // 花瓣與落葉翻面時變窄，做出旋轉感
        if (uGlow < 0.5) q.y /= mix(1.0, 0.45 + 0.55 * abs(vSpin), step(uFall, 1.0));
        if (max(abs(q.x), abs(q.y)) > 0.45) discard;
        gl_FragColor = vec4(vColor * mix(1.0, 1.6, uGlow), vAlpha * 0.92);
      }`,
  })
  const object = new THREE.Points(geo, mat)
  object.frustumCulled = false
  object.renderOrder = 5
  object.onBeforeRender = (renderer, _s, camera) => {
    const h = renderer.getRenderTarget()?.height ?? renderer.domElement.height
    uniforms.uPx.value = (h * (camera as THREE.PerspectiveCamera).projectionMatrix.elements[5]) / 2
  }
  return {
    object,
    update(time: number, focus: THREE.Vector3) {
      uniforms.uTime.value = time
      uniforms.uFocus.value.copy(focus)
    },
  }
}

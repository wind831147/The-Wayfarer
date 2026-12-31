import * as THREE from 'three'
import { box, Cards, fuse, type Mats, tube } from './build.ts'
import * as paint from './paint.ts'
import { HOLES } from './scenery.ts'

/** 劇情裡會出現、消失的小物。原點在格子中央的地面。 */
const disc = (M: THREE.Material, r0: number, r1: number, h: number, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, 14), M)
  m.position.set(x, y + h / 2, z)
  m.castShadow = m.receiveShadow = true
  return m
}
const group = (...parts: THREE.Object3D[]) => { const g = new THREE.Group(); g.add(...parts); return g }
const pole = (M: Mats, length = 3.4) => tube([[0, -length / 2, 0], [0.02, 0, 0], [0, length / 2, 0]], 0.06, M.culm, 1, 1, 6, 6)
const twig = (M: Mats, leafy: boolean) => {
  // 站在 (28,22) 就搆得到最左邊那個洞；格子是 (28,21)
  const g = group(tube([[0, 0, 0], [-0.03, 0.12, 0.22], [-0.1, 0.42, 0.42]], 0.028, M.culm, 1, 1, 4, 5))
  if (leafy) {
    const leaves = new Cards(paint.bambooSpray(9))
    leaves.add(-0.1, 0.02, 0.45, { scale: 0.42 }).add(-0.02, 0.2, 0.36, { scale: 0.34, flip: true })
    g.add(leaves.build())
  }
  g.position.set(HOLES.x - 28.5, HOLES.y, 0.68)
  return g
}

/** 茶盞放在碑前的石座上，盞口的位置，相對於格子中央。靠東一點，提燈的人站在西邊才不會擋住。 */
export const CUP = { x: 0.24, y: 0.3, z: 0.3 }

const KINDS: Record<string, (M: Mats) => THREE.Object3D> = {
  cup: (M) => group(disc(M.porcelain, 0.1, 0.15, 0.17, CUP.x, 0.13, CUP.z), disc(M.leaf, 0.12, 0.12, 0.01, CUP.x, 0.285, CUP.z)),
  inkbox: (M) => group(box(0.46, 0.18, 0.32, M.dark, 0.05, 1.02, 0.05), box(0.24, 0.07, 0.18, M.iron, 0.05, 1.2, 0.05)),
  pack: (M) => group(box(0.34, 0.16, 0.3, M.paper, 0.1, 1.02, 0.1), box(0.36, 0.03, 0.05, M.clay, 0.1, 1.17, 0.1)),
  // 從硯盒底下掉出來的一張摺過的紙
  sheet: (M) => { const g = group(box(0.62, 0.02, 0.42, M.paper, 0, 0.03, 0), box(0.62, 0.012, 0.02, M.straw, 0, 0.046, 0)); g.rotation.y = 0.35; g.position.set(-0.1, 0, 0.1); return g },
  shoes: (M) => group(...[[-0.28, 0.4], [-0.1, 0.4]].map(([x, z]) => box(0.14, 0.1, 0.36, M.cloth, x, 0, z)), ...[[0.16, 0.42], [0.28, 0.42]].map(([x, z]) => box(0.09, 0.08, 0.22, M.clay, x, 0, z))),
  // 掛著的竹竿，轉軸在繩子上
  pole: (M) => { const g = new THREE.Group(); const p = pole(M, 1.9); p.position.y = -0.95; g.add(p); g.position.y = 2.05; return g },
  'pole-down': (M) => { const g = group(pole(M, 1.9)); g.rotation.set(0, 0.35, Math.PI / 2); g.position.y = 0.06; return g },
  tray: (M) => group(disc(M.leaf, 0.42, 0.4, 0.05, 0, 0.7), disc(M.leaf, 0.42, 0.4, 0.05, 1, 0.7)),
  'tray-over': (M) => { const g = group(disc(M.straw, 0.5, 0.5, 0.07)); g.rotation.z = 1.15; g.position.set(1.7, 0.44, 0.75); return g },
  leaves: (M) => group(disc(M.leaf, 0.42, 0.1, 0.2), disc(M.leaf, 0.16, 0.05, 0.08, 0.42, 0, 0.12), disc(M.leaf, 0.12, 0.05, 0.06, -0.4, 0, 0.18)),
  'twig-leaf': (M) => twig(M, true),
  'twig-bare': (M) => twig(M, false),
  split: (M) => { const g = group(tube([[-0.28, 0.06, 0], [0, 0.06, 0.03], [0.28, 0.06, 0]], 0.055, M.culm, 1, 1, 3, 6)); g.rotation.y = 0.5; return g },
  // 關著的大門：兩扇舊木板，一把鎖
  doors: (M) => {
    const g = group(box(3, 2.5, 0.16, M.post, 0, 0, 0), box(0.06, 2.5, 0.2, M.dark, 0, 0, 0.02), box(0.3, 0.26, 0.12, M.iron, 0, 1.1, 0.14))
    for (const y of [0.4, 1.9]) g.add(box(2.9, 0.14, 0.05, M.wood, 0, y, 0.1))
    return g
  },
}

export function buildThing(M: Mats, kind: string): THREE.Object3D {
  const g = new THREE.Group()
  const make = KINDS[kind]
  // 掛著的竹竿會動，不能合併進一個網格
  if (make) g.add(kind === 'pole' ? make(M) : fuse(group(make(M))))
  return g
}

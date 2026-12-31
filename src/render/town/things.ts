import * as THREE from 'three'
import { toTexture } from '../pixel.ts'
import { box, fuse, type Mats, propCard, tube } from './build.ts'
import { facadeGlow } from './paint.ts'
import { EAVES, halo, HOLES } from './scenery.ts'

/** 劇情裡會出現、消失的小物。原點在格子中央的地面。 */
const group = (...parts: THREE.Object3D[]) => { const g = new THREE.Group(); g.add(...parts); return g }
const pole = (M: Mats, length = 3.4) => tube([[0, -length / 2, 0], [0.02, 0, 0], [0, length / 2, 0]], 0.06, M.culm, 1, 1, 6, 6)
/** 插在門楣最左邊那個洞。站在 (28,22) 就搆得到；格子是 (28,21)。 */
const twig = (M: Mats, state: number) => propCard(M, 'sprig', [HOLES.x - 28.5, HOLES.y, 0.7], state)
/** 一整排，每三根夾一根沒葉子的，才不會都長一個樣。 */
const twigs = (M: Mats, n: number) => group(...Array.from({ length: n }, (_, i) => propCard(M, 'sprig', [HOLES.x + i * HOLES.step - 28.5, HOLES.y, 0.7 + (i % 2) * 0.02], i % 3 === 2 ? 1 : 0)))
/** 斜斜躺在寫字桌上，鏡頭從前面看得到盒面。 */
const onDesk = (M: Mats, image: 'inkstone' | 'medicine', x: number) => { const m = propCard(M, image, [x, 1.2, 0.1]); m.rotation.x = -0.75; return m }
/** 茶盞放在碑前的石座上，盞口的位置，相對於格子中央。靠東一點，提燈的人站在西邊才不會擋住。 */
export const CUP = { x: 0.24, y: 0.3, z: 0.3 }

const shut = (M: Mats, lock: number) => {
  const g = group(box(3, 2.5, 0.16, M.post, 0, 0, 0), box(0.06, 2.5, 0.2, M.dark, 0, 0, 0.02), propCard(M, 'gate-lock', [0, 1.35, 0.2], lock))
  for (const y of [0.4, 1.9]) g.add(box(2.9, 0.14, 0.05, M.wood, 0, y, 0.1))
  return g
}

const KINDS: Record<string, (M: Mats) => THREE.Object3D> = {
  cup: (M) => propCard(M, 'teacup', [CUP.x, 0.13, CUP.z]),
  inkbox: (M) => onDesk(M, 'inkstone', 0),
  pack: (M) => onDesk(M, 'medicine', 0.1),
  // 從硯盒底下掉出來的一張摺過的紙
  sheet: (M) => propCard(M, 'paper-loose', [-0.1, 0.1, 0.3]),
  shoes: (M) => group(...[[-0.28, 0.4], [-0.1, 0.4]].map(([x, z]) => box(0.14, 0.1, 0.36, M.cloth, x, 0, z)), ...[[0.16, 0.42], [0.28, 0.42]].map(([x, z]) => box(0.09, 0.08, 0.22, M.clay, x, 0, z))),
  // 掛著的竹竿，轉軸在繩子上
  pole: (M) => { const g = new THREE.Group(); const p = pole(M, 1.9); p.position.y = -0.95; g.add(p); g.position.y = 2.05; return g },
  'pole-down': (M) => { const g = group(pole(M, 1.9)); g.rotation.set(0, 0.35, Math.PI / 2); g.position.y = 0.06; return g },
  // 竹篩佔兩格，中心在兩格中間
  tray: (M) => propCard(M, 'tea-tray', [0.5, 0, 0.05]),
  'tray-over': (M) => propCard(M, 'tea-tray', [0.5, 0, 0.05], 1),
  'leaves-1': (M) => propCard(M, 'tea-pile', [0, 0.1, 0.1]),
  'leaves-2': (M) => propCard(M, 'tea-pile', [0, 0.1, 0.1], 1),
  'leaves-3': (M) => propCard(M, 'tea-pile', [0, 0.1, 0.1], 2),
  'twig-leaf': (M) => twig(M, 0),
  'twig-bare': (M) => twig(M, 1),
  // 一年一年插上去的：先是十來根，後來插滿
  'twigs-10': (M) => twigs(M, 10),
  'twigs-full': (M) => twigs(M, HOLES.count),
  // 攤滿紙的竹篩，蓋在空的那個前面
  'paper-tray': (M) => propCard(M, 'paper-tray', [0, 0, 0.55]),
  die: (M) => { const m = propCard(M, 'dice', [0, 0, 0.2]); m.scale.setScalar(0.5); return m },
  basket: (M) => propCard(M, 'basket', [0, 0, 0.1]),
  'jar-full': (M) => propCard(M, 'jar', [0, 0, 0.1], 1),
  'jar-empty': (M) => propCard(M, 'jar', [0, 0, 0.1], 2),
  'jar-lid': (M) => propCard(M, 'jar-lid', [0, 0, 0.1], 1),
  'dug-soil': (M) => propCard(M, 'dug-soil', [0, 0.02, 0]),
  papers: (M) => group(...[[-0.9, 0.2], [0, -0.1], [0.8, 0.35], [-0.4, 0.75], [0.5, 0.95], [1.5, 0.1]].map(([x, z], i) => propCard(M, 'paper-loose', [x, 0.05, z], i % 3))),
  target: (M) => propCard(M, 'target', [0, 0, 0.1]),
  'target-down': (M) => propCard(M, 'target', [0, 0, 0.1], 1),
  split: (M) => { const g = group(tube([[-0.28, 0.06, 0], [0, 0.06, 0.03], [0.28, 0.06, 0]], 0.055, M.culm, 1, 1, 3, 6)); g.rotation.y = 0.5; return g },
  // 被撬斷的鎖，掛在開著的門邊
  'lock-broken': (M) => propCard(M, 'gate-lock', [0, 1.35, 0.72], 1),
  // 牆上的刀痕，有深有淺，有高有低
  scars: (M) => group(...[[-1, 1.5, 0.5, 0.9], [-0.5, 1.05, -0.7, 0.6], [0.1, 1.75, 0.35, 1.15], [0.5, 0.9, 0.9, 0.5], [1, 1.35, -0.4, 0.8], [1.4, 1.9, 0.6, 0.45]].map(([x, y, roll, long]) => { const m = box(long, 0.055, 0.03, M.dark, x, y, 0); m.rotation.z = roll; return m })),
  bundle: (M) => propCard(M, 'bundle', [0, 0, 0.2]),
  'bundle-open': (M) => propCard(M, 'bundle', [0, 0, 0.2], 1),
  paper: (M) => propCard(M, 'paper-loose', [0, 0.05, 0.1]),
  'grave-lamp': (M) => group(propCard(M, 'grave-lamp', [CUP.x, 0.02, CUP.z + 0.1])),
  buckets: (M) => propCard(M, 'buckets', [0.4, 0, 0.6]),
  umbrella: (M) => { const m = propCard(M, 'umbrella', [0, 0, 0.1]); m.scale.setScalar(1.7); m.rotation.z = -0.25; return m },
  'new-shoes': (M) => propCard(M, 'shoes', [0, 0, 0.2]),
  'desk-cup': (M) => propCard(M, 'teacup', [0.3, 1.02, 0.3]),
  // 關著的大門：兩扇舊木板，一把鎖
  doors: (M) => shut(M, 0),
  'doors-relocked': (M) => shut(M, 2),
}

export function buildThing(M: Mats, kind: string): THREE.Object3D {
  const g = new THREE.Group()
  const make = KINDS[kind]
  // 掛著的竹竿會動，不能合併進一個網格
  if (make) g.add(kind === 'pole' ? make(M) : fuse(group(make(M))))
  // 光暈不受光，遠遠看也是一盞燈
  if (kind === 'grave-lamp') { const glow = halo(2.6, 0.55); glow.position.set(CUP.x, 0.42, CUP.z + 0.3); g.add(glow) }
  // 別人家的一扇窗。不是光源：會亮會滅，但不多一盞燈，也不用重編著色程式。擺在窗子前面那一格，圖稍微離開牆，才不會斜進牆裡
  if (kind === 'window-light') {
    const pane = new THREE.Sprite(new THREE.SpriteMaterial({ map: toTexture(facadeGlow(1.5, EAVES, 'w')), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))
    pane.scale.set(1.5, EAVES, 1)
    pane.position.set(-0.5, EAVES / 2, -0.05)
    const glow = halo(4.6, 0.5)
    glow.position.set(-0.5, 2.2, 0.1)
    g.add(pane, glow)
  }
  return g
}

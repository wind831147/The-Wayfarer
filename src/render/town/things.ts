import * as THREE from 'three'
import { box, fuse, type Mats, propCard, tube } from './build.ts'
import { HOLES } from './scenery.ts'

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
  // 關著的大門：兩扇舊木板，一把鎖
  doors: (M) => {
    const g = group(box(3, 2.5, 0.16, M.post, 0, 0, 0), box(0.06, 2.5, 0.2, M.dark, 0, 0, 0.02), propCard(M, 'gate-lock', [0, 1.35, 0.2]))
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

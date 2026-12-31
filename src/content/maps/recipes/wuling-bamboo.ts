import type { Build, MapRecipe, Pt } from '../types.ts'

const bamboo = (at: Pt, size: Pt): Build => ({ kind: 'bamboo', at, size })

/**
 * 霧嶺村・竹林與程家廢宅。佈局已定案，來源與為什麼這樣排寫在 map-design skill 的 assets/wuling-bamboo.ts。
 * 竹子比鏡頭還高，會一路擋到北邊，所以只種在主角走不到的南北線上。
 */
export const wulingBamboo: MapRecipe = {
  id: 'wuling-bamboo', name: '霧嶺村・竹林與程家廢宅', season: 'wuling', size: [72, 44], seed: 12, base: 'grass',
  spawn: [58, 19], exit: [58, 17], waypoints: [], arena: [30, 27],
  ops: [
    // 廢宅整座墊高兩格：進門先上石階，門樓才不會擋住院子裡的人
    { op: 'rect', at: [17, 0], size: [27, 20], h: 2 },
    { op: 'rect', at: [0, 0], size: [16, 23], h: 2 },
    { op: 'rect', at: [0, 0], size: [16, 15], h: 4 },
    { op: 'river', points: [[72, 39], [44, 40], [20, 39], [-1, 41]], width: 3.4 },
    { op: 'stairs', at: [29, 18], size: [3, 1], h: 1.5 },
    { op: 'stairs', at: [29, 19], size: [3, 1], h: 0.5 },
    { op: 'stairs', at: [11, 23], size: [3, 1], h: 1.5 },
    { op: 'stairs', at: [11, 24], size: [3, 1], h: 0.5 },
    { op: 'stairs', at: [11, 15], size: [3, 1], h: 3.5 },
    { op: 'stairs', at: [11, 16], size: [3, 1], h: 2.5 },
    { op: 'path', points: [[58, 16], [58, 34], [38, 34], [32, 28]], width: 3 },
    { op: 'rect', at: [23, 23], size: [15, 9], t: 'soil' },
    { op: 'path', points: [[24, 29], [12, 29], [12, 10]], width: 2.4 },
    { op: 'path', points: [[30, 22], [30, 12]], width: 3, t: 'stone' },
    { op: 'path', points: [[12, 29], [6, 32]], width: 2.4 },
  ],
  builds: [
    { kind: 'gate', name: '廢宅大門', at: [26, 20], size: [9, 2], h: 3.5, open: 3 },
    { kind: 'wall', at: [17, 21], size: [9, 1] },
    { kind: 'wall', at: [35, 21], size: [9, 1] },
    { kind: 'wall', at: [21, 5], size: [19, 1], h: 3.4 },
    { kind: 'wall', at: [21, 6], size: [1, 4], h: 3 },
    { kind: 'wall', at: [39, 6], size: [1, 4], h: 3 },
    { kind: 'eaves', name: '半邊屋頂', at: [21, 5], size: [10, 6], h: 3.4 },
    { kind: 'table', name: '石桌', at: [33, 9], size: [2, 1] },
    bamboo([44, 0], [12, 31]), bamboo([61, 8], [11, 25]), bamboo([56, 0], [16, 8]), bamboo([17, 0], [27, 3]),
    bamboo([0, 0], [8, 15]), bamboo([0, 15], [8, 8]), bamboo([8, 0], [8, 6]), bamboo([0, 23], [8, 5]),
    { kind: 'reeds', at: [0, 34], size: [8, 5] },
    { kind: 'reeds', at: [63, 33], size: [9, 5] },
    { kind: 'scrub', at: [9, 33], size: [27, 4], h: 0.6 },
  ],
}

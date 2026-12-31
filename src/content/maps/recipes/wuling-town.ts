import type { Build, MapRecipe, Pt } from '../types.ts'

/** 十一座墳：前排六、後排五，前後隔五格，站在後排前面才不會被前排的碑擋住腳。 */
const GRAVES: Pt[] = [[50, 36], [54, 36], [58, 36], [62, 36], [66, 36], [70, 36], [52, 31], [56, 31], [60, 31], [64, 31], [68, 31]]
const tea = (at: Pt, size: Pt): Build => ({ kind: 'tea', at, size })
const pile = (at: Pt, size: Pt, h = 1.2): Build => ({ kind: 'pile', at, size, h })

/**
 * 霧嶺村・鎮上。佈局已定案，來源與為什麼這樣排寫在 map-design skill 的 assets/wuling-town.ts，改了那邊要一起改這裡。
 * 三層高度：主角家 4、茶田 2、村街 0。路折兩次才走到村口。
 */
export const wulingTown: MapRecipe = {
  id: 'wuling-town', name: '霧嶺村・鎮上', season: 'wuling', size: [88, 50], seed: 11, base: 'grass',
  spawn: [44, 11], exit: [8, 19], waypoints: [],
  ops: [
    { op: 'rect', at: [0, 0], size: [58, 28], h: 2 },
    { op: 'rect', at: [0, 0], size: [58, 14], h: 4 },
    { op: 'river', points: [[76, -1], [78, 20], [77, 41], [80, 51]], width: 5 },
    { op: 'river', points: [[9, 46], [40, 47], [77, 48]], width: 1.8 },
    { op: 'stairs', at: [21, 14], size: [4, 1], h: 3.5 },
    { op: 'stairs', at: [21, 15], size: [4, 1], h: 2.5 },
    { op: 'stairs', at: [38, 28], size: [4, 1], h: 1.5 },
    { op: 'stairs', at: [38, 29], size: [4, 1], h: 0.5 },
    { op: 'path', points: [[47, 11], [22.5, 11], [22.5, 19]], width: 3 },
    { op: 'path', points: [[22.5, 11], [13, 10]], width: 3 },
    { op: 'path', points: [[7, 19], [52, 19]], width: 3.4 },
    { op: 'path', points: [[39.5, 19], [39.5, 40]], width: 3 },
    { op: 'path', points: [[12, 40], [40, 40], [54, 41], [83, 41]], width: 4 },
    { op: 'rect', at: [22, 36], size: [16, 8], t: 'soil' },
  ],
  builds: [
    { kind: 'house', name: '主角家', at: [38, 3], size: [8, 5], bays: 'wpdw', lit: true },
    { kind: 'desk', name: '寫字桌', at: [39, 8], size: [2, 1] },
    { kind: 'vat', name: '水缸', at: [46, 8], size: [1, 1] },
    { kind: 'firewood', name: '柴堆', at: [48, 5], size: [3, 2] },
    { kind: 'fence', name: '籬笆', at: [33, 8], size: [5, 1] },
    { kind: 'garden', at: [33, 3], size: [5, 3] },
    { kind: 'posts', name: '晾衣的竹竿', at: [48, 12], size: [1, 1] },
    { kind: 'sieve', name: '曬茶的竹篩', at: [43, 13], size: [2, 1] },
    { kind: 'house', name: '鄰居家', at: [26, 3], size: [7, 4], bays: 'dpwd' },
    { kind: 'house', name: '鄰居家', at: [12, 3], size: [7, 4], bays: 'dwpd' },
    { kind: 'house', name: '鄰居家', at: [13, 31], size: [7, 4], bays: 'dpwd' },
    tea([8, 0], [50, 3]), tea([8, 3], [4, 11]), tea([51, 3], [7, 4]), tea([50, 7], [8, 7]), tea([28, 16], [18, 1]),
    { kind: 'sprouts', at: [8, 22], size: [30, 3] }, tea([8, 25], [30, 3]), { kind: 'sprouts', at: [42, 22], size: [16, 3] }, tea([42, 25], [16, 3]),
    { kind: 'house', name: '程伯小屋', at: [51, 14], size: [6, 4], bays: 'wdp' },
    { kind: 'sieve', name: '曬紙的竹篩', at: [52, 20], size: [3, 1] },
    { kind: 'house', name: '羅嬸茶焙', at: [24, 30], size: [11, 5], bays: 'wpdwpw' },
    { kind: 'post', name: '刻痕柱', at: [35, 35], size: [1, 1], h: 3.2 },
    { kind: 'post', name: '西邊柱子', at: [23, 35], size: [1, 1], h: 3.2 },
    { kind: 'baskets', at: [21, 35], size: [2, 1], h: 1.6 },
    { kind: 'wok', name: '焙焦的鍋', at: [32, 35], size: [1, 1] },
    { kind: 'house', name: '麻叔家', at: [43, 31], size: [6, 4], bays: 'wdw' },
    { kind: 'sty', name: '豬圈', at: [49, 28], size: [2, 3] },
    // 屋子和崖壁之間堆滿柴與籮筐，人才不會走進去看不見
    pile([24, 28], [11, 2]), pile([43, 28], [6, 3]), pile([13, 28], [7, 3]), pile([35, 28], [1, 7], 1), pile([23, 28], [1, 7], 1),
    { kind: 'well', name: '井', at: [45, 38], size: [2, 1] },
    ...GRAVES.map((at): Build => ({ kind: 'grave', name: '墳', at, size: [1, 1], h: 1.4 })),
    // 佈局檔在 (51,38) 有一只甕：要到 1-5 才挖出來，那一關再放
    { kind: 'camphor', name: '老樟樹', at: [61, 25], size: [3, 3], h: 12 },
    { kind: 'reeds', at: [58, 0], size: [3, 12] },
    { kind: 'reeds', at: [58, 12], size: [16, 10] },
    // 收邊：竹林擋住地圖盡頭，只長在主角走不到的南北線上
    { kind: 'bamboo', at: [0, 0], size: [8, 14] },
    { kind: 'bamboo', at: [0, 14], size: [8, 14] },
    { kind: 'bamboo', at: [0, 28], size: [8, 18] },
    { kind: 'bamboo', at: [61, 0], size: [13, 12] },
    { kind: 'bamboo', at: [81, 0], size: [7, 37] },
    { kind: 'reeds', at: [0, 46], size: [8, 4] },
    { kind: 'reeds', at: [84, 37], size: [4, 13] },
  ],
}

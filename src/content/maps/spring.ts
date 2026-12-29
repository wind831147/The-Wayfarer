import type { MapRecipe } from '../../world/types.ts'

/** 春：低地村落 → 過河 → 登上千年櫻丘。 */
export const spring: MapRecipe = {
  id: 'spring', name: '櫻霞之里', season: 'spring', size: [48, 30], seed: 101, base: 'grass',
  spawn: [3, 20], exit: [45, 20],
  arena: [40, 15],
  waypoints: [
    { name: '初春村口', at: [11, 18] },
    { name: '櫻川木橋', at: [21, 18] },
    { name: '朱紅鳥居', at: [32, 14] },
    { name: '千年櫻丘', at: [38, 6] },
    { name: '東方花道', at: [42, 20] },
  ],
  ops: [
    { op: 'rect', at: [27, 0], size: [21, 12], h: 1 },
    { op: 'rect', at: [25, 0], size: [2, 8], h: 1 },
    { op: 'rect', at: [33, 0], size: [15, 7], h: 2 },
    { op: 'river', points: [[18, -1], [19, 8], [21, 16], [20, 30]], width: 3.4 },
    { op: 'blob', at: [8, 26], r: 2.6, t: 'water' },
    { op: 'stairs', at: [31, 12], size: [3, 1], h: 0.5 },
    { op: 'stairs', at: [37, 7], size: [3, 1], h: 1.5 },
    { op: 'path', points: [[0, 20], [6, 20], [11, 18], [32, 18], [45, 20], [47, 20]], width: 2.2 },
    { op: 'path', points: [[32, 18], [32, 9], [38, 9], [38, 5]], width: 2.2 },
    { op: 'path', points: [[9, 18], [9, 14], [14, 14]], width: 1.4 },
    { op: 'prop', kind: 'house', at: [5, 10] },
    { op: 'prop', kind: 'house', at: [11, 10] },
    { op: 'prop', kind: 'torii', at: [32, 14] },
    { op: 'prop', kind: 'tree', at: [38, 3], scale: 1.9 },
    { op: 'prop', kind: 'lantern', at: [17, 16] },
    { op: 'prop', kind: 'lantern', at: [24, 16] },
    { op: 'scatter', kinds: ['tree'], density: 0.3, area: { at: [0, 0], size: [17, 8] } },
    { op: 'scatter', kinds: ['tree'], density: 0.22, area: { at: [33, 0], size: [15, 3] } },
    { op: 'scatter', kinds: ['tree', 'tree', 'bush'], density: 0.05 },
    { op: 'scatter', kinds: ['flower', 'flower', 'tuft'], density: 0.3 },
    { op: 'scatter', kinds: ['rock'], density: 0.01 },
  ],
}

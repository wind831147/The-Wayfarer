import type { Season } from '../content/maps/index.ts'

/** 色階一律由暗到亮 5 階。 */
export type Ramp = [string, string, string, string, string]

export interface SeasonTheme {
  ramps: Record<'grass' | 'path' | 'soil' | 'sand' | 'stone' | 'cliff' | 'water' | 'ice' | 'wood' | 'roof' | 'plaster', Ramp>
  /** 闊葉樹冠；多組會隨機混用。 */
  leaves: Ramp[]
  pine: Ramp
  bush: Ramp
  flowers: string[]
  fog: string
  /** 霧從離鏡頭幾格開始、幾格全白。 */
  fogRange?: [near: number, far: number]
  sun: { color: string; intensity: number; dir: [number, number, number] }
  hemi: { sky: string; ground: string; intensity: number }
  /** 人自己發多少光。夜裡高，人才不會糊進背景。 */
  people?: number
  /** 燈籠、窗戶等人造光強度（0 = 白天熄燈）。 */
  lamps: number
  bloom: { strength: number; threshold: number }
  /** black、white 是最暗與最亮的顏色；寫了就會保住暖色與藍色，不跟著一起變灰。 */
  grade: { tint: string; saturation: number; contrast: number; vignette: number; black?: string; white?: string }
  particles: { colors: string[]; count: number; size: number; fall: number; drift: number; glow: boolean }
  /** 天空與兩層遠山，只有放低的鏡頭看得到。四季的鏡頭看不到天空，所以沒有。 */
  sky?: { top: string; mid: string; low: string; hills: [color: string, opacity: number][] }
}

const WOOD: Ramp = ['#3d2519', '#5b3a26', '#7a5133', '#976a43', '#b58658']
const PLASTER: Ramp = ['#a8957a', '#c5b394', '#dccdaf', '#ebdfc5', '#f7efdc']
const PINE: Ramp = ['#143029', '#1e463a', '#2d5e48', '#437956', '#639766']

export const THEMES: Record<Season, SeasonTheme> = {
  spring: {
    ramps: {
      grass: ['#4b7f3c', '#5f9845', '#76ae4e', '#8fc25b', '#b0d673'],
      path: ['#96764f', '#b08d61', '#c6a475', '#d8ba8b', '#e8d0a5'],
      soil: ['#54382a', '#694835', '#7f5a41', '#956d4f', '#ab8362'],
      sand: ['#c2a26c', '#d3b67f', '#e2c994', '#eed9aa', '#f8e8c4'],
      stone: ['#6c6f78', '#858891', '#9da0a7', '#b5b7bc', '#cdced0'],
      cliff: ['#5a4636', '#735b45', '#8d7257', '#a58a6b', '#bea383'],
      water: ['#2b6f9c', '#3787b1', '#4a9fc4', '#6bbad6', '#a5dcea'],
      ice: ['#7fb0cd', '#97c3da', '#afd4e6', '#c8e4f0', '#e4f4fa'],
      wood: WOOD, plaster: PLASTER,
      roof: ['#2f4157', '#3f5670', '#516d89', '#6785a0', '#83a0b8'],
    },
    leaves: [['#a34a72', '#c9688f', '#e58bac', '#f5b0c8', '#ffd9e5'], ['#b0557c', '#d67a9f', '#efa0bd', '#fac4d6', '#ffe8ef']],
    pine: PINE, bush: ['#2f6234', '#417d3d', '#589648', '#75af57', '#9ac872'],
    flowers: ['#ffffff', '#ffd65c', '#ff8fb5', '#b99cff'],
    fog: '#cfe4ec',
    sun: { color: '#fff0d2', intensity: 2.9, dir: [-0.55, 1, 0.55] },
    hemi: { sky: '#cfe3ff', ground: '#8a9a68', intensity: 1.5 },
    lamps: 0, bloom: { strength: 0.22, threshold: 0.86 },
    grade: { tint: '#fff8f4', saturation: 1.08, contrast: 1.05, vignette: 0.32 },
    particles: { colors: ['#ffc3d6', '#ffe1ea', '#f79bb9'], count: 260, size: 0.11, fall: 0.7, drift: 0.9, glow: false },
  },
  summer: {
    ramps: {
      grass: ['#2c6e38', '#3a863d', '#4f9f42', '#6cb74a', '#95cf5c'],
      path: ['#a5834f', '#bd9a62', '#d1b077', '#e2c68f', '#f1dcac'],
      soil: ['#573826', '#6e4930', '#865b3c', '#9d704b', '#b4875e'],
      sand: ['#d5b272', '#e3c485', '#efd59b', '#f8e4b3', '#fff2cf'],
      stone: ['#6d7078', '#878a90', '#a1a3a6', '#babbba', '#d3d2cd'],
      cliff: ['#665039', '#80674a', '#9a805e', '#b39974', '#ccb38d'],
      water: ['#0c6c9c', '#1287b4', '#1fa4c6', '#48c2d6', '#9be7e8'],
      ice: ['#7fb0cd', '#97c3da', '#afd4e6', '#c8e4f0', '#e4f4fa'],
      wood: WOOD, plaster: ['#b7b3a4', '#d0ccbc', '#e4e1d3', '#f1efe5', '#fcfbf5'],
      roof: ['#8b3526', '#a84531', '#c35a3f', '#d97553', '#ec946e'],
    },
    leaves: [['#174e30', '#23683a', '#368343', '#549e4c', '#83bd5f'], ['#1d5a2c', '#2d7435', '#45903e', '#66aa49', '#97c960']],
    pine: PINE, bush: ['#1d5630', '#2b6e38', '#418a41', '#62a54c', '#90c161'],
    flowers: ['#ff6b4a', '#ffd23c', '#ffffff', '#ff8ad0'],
    fog: '#a9dcec',
    sun: { color: '#fff6dc', intensity: 3.5, dir: [-0.4, 1.2, 0.45] },
    hemi: { sky: '#c0e4ff', ground: '#9ba566', intensity: 1.45 },
    lamps: 0, bloom: { strength: 0.2, threshold: 0.9 },
    grade: { tint: '#fffdf2', saturation: 1.14, contrast: 1.07, vignette: 0.28 },
    particles: { colors: ['#fffbd6', '#ffffff'], count: 90, size: 0.06, fall: -0.12, drift: 0.5, glow: true },
  },
  autumn: {
    ramps: {
      grass: ['#7a6529', '#947a31', '#ad913c', '#c4a84c', '#dac267'],
      path: ['#8a6a55', '#a38168', '#ba997e', '#cfb196', '#e2c9b0'],
      soil: ['#43291f', '#57372a', '#6c4735', '#825943', '#986d54'],
      sand: ['#b99462', '#cba876', '#dabb8b', '#e7cda2', '#f3dfbc'],
      stone: ['#635f62', '#7c7778', '#96908e', '#aea8a4', '#c7c1bb'],
      cliff: ['#4e3930', '#674c3e', '#80614e', '#997861', '#b29178'],
      water: ['#2c5f86', '#3b78a0', '#5593b5', '#86b2c4', '#e0d6bd'],
      ice: ['#7fb0cd', '#97c3da', '#afd4e6', '#c8e4f0', '#e4f4fa'],
      wood: WOOD, plaster: PLASTER,
      roof: ['#3e2a2c', '#543a3a', '#6c4d49', '#856259', '#9f7b6d'],
    },
    leaves: [['#94480f', '#bd6614', '#dd881d', '#f1a932', '#ffcf62'], ['#7a2219', '#a5321d', '#cb4b22', '#e76d2c', '#fa9a45'], ['#661c20', '#8d2724', '#b23a2b', '#d15537', '#e97c4f']],
    pine: PINE, bush: ['#6b3a1c', '#8a4f22', '#a9682b', '#c58439', '#dda450'],
    flowers: ['#ffb13d', '#e8643a', '#fff0c8'],
    fog: '#eec39a',
    sun: { color: '#ffcf9a', intensity: 3.3, dir: [-0.95, 0.75, 0.6] },
    hemi: { sky: '#cfc6e0', ground: '#86706a', intensity: 1.35 },
    lamps: 0.55, bloom: { strength: 0.34, threshold: 0.82 },
    grade: { tint: '#fff4e6', saturation: 1.1, contrast: 1.08, vignette: 0.42 },
    particles: { colors: ['#d9502a', '#f0962e', '#a83224', '#ffc44f'], count: 200, size: 0.13, fall: 0.9, drift: 1.2, glow: false },
  },
  winter: {
    ramps: {
      grass: ['#a9bdd6', '#c0d1e4', '#d5e2ef', '#e7eff7', '#f8fbff'],
      path: ['#8391a8', '#98a6ba', '#adb9ca', '#c2ccd9', '#d7dfe8'],
      soil: ['#4b4245', '#5f5558', '#756a6c', '#8c8181', '#a49999'],
      sand: ['#a9a9b3', '#bcbcc4', '#cecdd3', '#dfdee2', '#efeff1'],
      stone: ['#525a6b', '#697282', '#828b9a', '#9ca4b1', '#b8bfc9'],
      cliff: ['#3b4358', '#4d566e', '#626c85', '#7a859d', '#97a2b7'],
      water: ['#1b3356', '#25456d', '#355c86', '#5380a6', '#94bbd3'],
      ice: ['#5f93bd', '#78aacd', '#93c0db', '#b3d7e8', '#def3fa'],
      wood: ['#2f2224', '#463336', '#5f4746', '#785d59', '#93776f'], plaster: PLASTER,
      roof: ['#a3b6d0', '#bccbdf', '#d3dfec', '#e6eef6', '#f8fbff'],
    },
    leaves: [['#8fa6c4', '#adc1d9', '#cad9ea', '#e2ecf6', '#fbfdff']],
    pine: ['#16323d', '#214652', '#315f68', '#a9c3d6', '#f2f8ff'],
    bush: ['#7f97b5', '#a2b6ce', '#c3d2e4', '#dee8f3', '#fafcff'],
    flowers: ['#bcd8f5', '#ffffff'],
    fog: '#33466f',
    sun: { color: '#a9c4ff', intensity: 1.7, dir: [-0.6, 1, 0.5] },
    hemi: { sky: '#7f9ad6', ground: '#46557f', intensity: 1.15 },
    lamps: 1, bloom: { strength: 0.5, threshold: 0.72 },
    grade: { tint: '#eaf1ff', saturation: 1.08, contrast: 1.07, vignette: 0.5 },
    particles: { colors: ['#ffffff', '#dcebff'], count: 620, size: 0.075, fall: 1.1, drift: 0.55, glow: false },
  },
}

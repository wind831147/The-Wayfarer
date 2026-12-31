import type { MapRecipe, Tone } from '../content/maps/index.ts'
import { type Ramp, type SeasonTheme, THEMES } from './theme.ts'
import { W } from './town/paint.ts'

const ICE: Ramp = ['#7fb0cd', '#97c3da', '#afd4e6', '#c8e4f0', '#e4f4fa']

/** 霧嶺村不會變的部分：地面、草木、房屋的顏色。青灰與茶綠為主，暖色留給燈籠。 */
const WULING: Pick<SeasonTheme, 'ramps' | 'leaves' | 'pine' | 'bush' | 'flowers'> = {
  ramps: { grass: W.grass, path: W.slab, soil: W.earth, sand: W.straw, stone: W.tomb, cliff: W.mud, water: W.water, ice: ICE, wood: W.wood, roof: W.roof, plaster: W.plaster },
  leaves: [W.camphor], pine: W.camphor, bush: W.tea, flowers: ['#f0f1ea', '#d9c67c'],
}

/** 霧嶺村在不同時刻的光、霧與調色。數值從畫風樣張 mood.ts 來，太陽與飽和在遊戲裡調過。 */
type Mood = Omit<SeasonTheme, keyof typeof WULING>
const TONES: Record<Exclude<Tone, 'dusk' | 'pale'>, Omit<SeasonTheme, keyof typeof WULING>> = {
  // 清麗：晨光從左上斜進來，茶綠與天色都透一點
  qing: {
    fog: '#cfe3df', fogRange: [33, 54],
    sun: { color: '#ffdca6', intensity: 3.5, dir: [-0.88, 0.75, 0.55] },
    hemi: { sky: '#c4e2ec', ground: '#7d9474', intensity: 1.75 },
    people: 0.1, lamps: 0, bloom: { strength: 0.2, threshold: 0.92 },
    grade: { tint: '#fffbf4', saturation: 1.12, contrast: 1.1, vignette: 0.2, black: '#0f1c1b', white: '#fffaf0' },
    particles: { colors: ['#c9d69a', '#93ac62', '#f1efdc'], count: 46, size: 0.09, fall: 0.45, drift: 0.7, glow: false },
    sky: { top: '#8fc3cf', mid: '#cfe5dc', low: '#cfe3df', hills: [['#8db7c2', 0.75], ['#5f97a0', 0.7]] },
  },
  // 天沒亮：濃霧，只有燈是黃的
  night: {
    fog: '#3d555c', fogRange: [28, 45],
    sun: { color: '#b4c6d0', intensity: 1.1, dir: [-0.6, 0.9, 0.45] },
    hemi: { sky: '#93a9b4', ground: '#46545a', intensity: 1.45 },
    people: 0.62, lamps: 1, bloom: { strength: 0.55, threshold: 0.82 },
    grade: { tint: '#f6fbff', saturation: 0.72, contrast: 1.08, vignette: 0.42, black: '#0b161b', white: '#fff6e2' },
    particles: { colors: ['#8fb2bd', '#a9c6cc'], count: 70, size: 0.045, fall: -0.05, drift: 0.35, glow: true },
    sky: { top: '#16262f', mid: '#233b43', low: '#3d555c', hills: [['#2a434b', 0.85], ['#1f353d', 0.9]] },
  },
  // 竹林：霧散了，光從竹葉間灑下來，全章最亮
  grove: {
    fog: '#e1e8d6', fogRange: [35, 60],
    sun: { color: '#fff0c4', intensity: 3.3, dir: [-0.6, 0.95, 0.5] },
    hemi: { sky: '#dcebe2', ground: '#8b9a76', intensity: 2 },
    people: 0.1, lamps: 0, bloom: { strength: 0.2, threshold: 0.95 },
    grade: { tint: '#fdfcf2', saturation: 1.02, contrast: 1.1, vignette: 0.14, black: '#181f20', white: '#fbf8ec' },
    particles: { colors: ['#c9d69a', '#93ac62', '#e3e6bd'], count: 90, size: 0.12, fall: 0.6, drift: 0.8, glow: false },
    sky: { top: '#c3d6cf', mid: '#dbe5d6', low: '#e1e8d6', hills: [['#98a6a2', 0.5], ['#74857f', 0.5]] },
  },
}

/** 兩個時刻之間：數字與顏色都取中間，其他照後面那個。 */
function between<T>(a: T, b: T, k: number): T {
  if (typeof a === 'number') return (a + ((b as number) - a) * k) as T
  if (typeof a === 'string' && a[0] === '#') return `#${[1, 3, 5].map((i) => Math.round(between(parseInt(a.slice(i, i + 2), 16), parseInt((b as string).slice(i, i + 2), 16), k)).toString(16).padStart(2, '0')).join('')}` as T
  if (Array.isArray(a)) return a.slice(0, (b as unknown[]).length).map((v, i) => between(v, (b as unknown[])[i], k)) as T
  if (typeof a === 'object' && a) return Object.fromEntries(Object.keys(a).map((key) => [key, between(a[key as keyof T], b[key as keyof T], k)])) as T
  return b
}
/** 黃昏：一半多一點已經是夜裡。 */
const DUSK: Mood = between<Mood>(TONES.qing, TONES.night, 0.58)
DUSK.particles.count = Math.round(DUSK.particles.count)

/** 最後一個清晨：和白天同一個太陽，幾乎沒有顏色。 */
const PALE: Mood = { ...TONES.qing, grade: { ...TONES.qing.grade, tint: '#f4f7f8', saturation: 0.22, contrast: 1.02 } }

/** 這張圖在這個時刻的樣子。四季沒有時刻之分。 */
export function themeFor({ season }: MapRecipe, tone: Tone): SeasonTheme {
  return season === 'wuling' ? { ...WULING, ...(tone === 'dusk' ? DUSK : tone === 'pale' ? PALE : TONES[tone]) } : THEMES[season]
}

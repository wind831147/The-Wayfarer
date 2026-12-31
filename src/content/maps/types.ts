export type Season = 'spring' | 'summer' | 'autumn' | 'winter'
/** 城鎮，和四季並列：決定用哪些顏色、房子與草木。霧嶺村。 */
export type Town = 'wuling'
/** 一個場面的時刻與色調：同一張圖可以是清晨，也可以是深夜。清麗、深夜、竹林。 */
export type Tone = 'qing' | 'night' | 'grove' | 'dusk' | 'pale'
export type Dir = 'n' | 's' | 'e' | 'w'
export type Pt = [x: number, z: number]

/** grass 是各季的「地被」：春夏是草、秋是枯草、冬是積雪，顏色由季節主題決定。 */
export type TerrainId = 'grass' | 'path' | 'soil' | 'sand' | 'stone' | 'water' | 'ice' | 'bridge' | 'stairs'

export type PropKind =
  | 'tree' | 'pine' | 'palm' | 'bush' | 'flower' | 'tuft' | 'rock' | 'sunflower' | 'pumpkin' | 'mushroom'
  | 'house' | 'torii' | 'lighthouse' | 'windmill' | 'crystal' | 'lantern'

/** 座標一律為格子座標：x 向東、z 向南（靠近鏡頭），(0,0) 是西北角。 */
export type MapOp =
  | { op: 'rect'; at: Pt; size: Pt; t?: TerrainId; h?: number }
  | { op: 'blob'; at: Pt; r: number; t?: TerrainId; h?: number }
  | { op: 'river'; points: Pt[]; width: number }
  /** 道路；經過水面自動變橋，經過樓梯不覆蓋。 */
  | { op: 'path'; points: Pt[]; width: number; t?: TerrainId }
  /** h 必須是兩側高度的中間值（連接 0 與 1 時為 0.5）；up 是往上走的方向。 */
  | { op: 'stairs'; at: Pt; size: Pt; h: number; up?: Dir }
  /** 1x1 物件以 at 為所在格；較大建築以 at 為西北角（torii 以 at 為中心）。 */
  | { op: 'prop'; kind: PropKind; at: Pt; scale?: number }
  /** 隨機散佈，會自動避開道路、路標、出入口與其他物件。 */
  | { op: 'scatter'; kinds: PropKind[]; density: number; area?: { at: Pt; size: Pt }; on?: TerrainId[] }

export interface Waypoint { name: string; at: Pt }

/**
 * 佔好幾格的房屋、草木與擺設，大小由配方指定。
 * 房屋類：house 平房、gate 門樓、wall 白牆、eaves 只剩半邊的屋頂（底下能走）
 * 草木類：camphor 老樟樹、bamboo 竹林、tea 茶叢、sprouts 剛種的矮茶、reeds 芒草、scrub 矮草叢（踩得過去）
 * 其餘是擺設，只有矮矮一件：墳、井、水缸、桌子、柴堆…
 */
export type BuildKind =
  | 'house' | 'gate' | 'wall' | 'eaves'
  | 'camphor' | 'bamboo' | 'tea' | 'sprouts' | 'reeds' | 'scrub'
  | 'grave' | 'well' | 'vat' | 'desk' | 'table' | 'firewood' | 'pile' | 'fence' | 'garden' | 'posts' | 'sieve' | 'post' | 'baskets' | 'wok' | 'sty' | 'urn'

export interface Build {
  kind: BuildKind
  name?: string
  at: Pt
  size: Pt
  /** 高幾格。不寫用該種類平常的高度。 */
  h?: number
  /** 房子正面由西到東每一間：w 窗、d 門、p 素牆。 */
  bays?: string
  /** 門樓中間空幾格可以走。 */
  open?: number
  /** 有人在家，夜裡窗戶亮著。整座鎮都睡了，只有這一盞。 */
  lit?: boolean
}

export interface MapRecipe {
  id: string
  name: string
  season: Season | Town
  size: Pt
  seed: number
  base: TerrainId
  spawn: Pt
  exit: Pt
  /** 依序造訪的景點；自動行走會走完全部再前往出口。 */
  waypoints: Waypoint[]
  /** 戰鬥舞台的中心；左右各 4 格、前後各 1 格必須平坦且沒有障礙。 */
  arena?: Pt
  ops: MapOp[]
  /** 房屋、草木與擺設，地形蓋好以後才放上去。 */
  builds?: Build[]
}

export interface PlacedProp { kind: PropKind; x: number; z: number; scale: number }

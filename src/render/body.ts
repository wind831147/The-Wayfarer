import type * as THREE from 'three'

/** 身體擺成什麼樣子。carry 是平常；其餘是劇情與比武用的。 */
export type BodyStance = 'carry' | 'idle' | 'step' | 'windup' | 'press' | 'open' | 'strike' | 'guard' | 'down' | 'crouch' | 'sit' | 'bow' | 'busy' | 'burst' | 'breathe' | 'draw' | 'pour'
/** 手上燈籠的樣子。 */
export interface LampState { lit: boolean; up: boolean; back: boolean; sway: number }

/** 場上的一個人。有圖集的畫成像素立牌（`Person`），沒有的是一個方塊。 */
export interface CharacterView {
  readonly object: THREE.Group
  stance: BodyStance
  /** 正在用多快的速度移動（格／秒），決定步伐。 */
  speed: number
  /** 舉手揮著，要人跟上。 */
  waving: boolean
  /** 自己發多少光：夜裡要高，人才不會糊進背景。 */
  light: number
  /** 燈籠在世界裡的位置，用來放光。 */
  lampAt(target: THREE.Vector3): THREE.Vector3
  setLamp(lamp: LampState, dt: number): void
  /** 換一套造型；不給就換回自己的。新的圖載好才換。 */
  wear(look: string | undefined): void
  setColor(hex: string): void
  /** 戰鬥姿勢：縮放整體並以白光表示受擊；不帶參數即復原。 */
  pose(scaleX?: number, scaleY?: number, flash?: number): void
  /** 受擊的白光，0 是沒有。 */
  glow(flash: number): void
  /** 朝向。0 是面對鏡頭。 */
  face(angle: number): void
  /** 每格都要呼叫。talking 是正在說話。 */
  update(dt: number, time: number, talking: boolean): void
  dispose(): void
}

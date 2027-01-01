import type { GameMap, Pt } from '../maps/index.ts'
import type { Actor } from './actor.ts'
import type { DrillRound, Flags, Step } from './types.ts'

/** 這一格玩家做了什麼。 */
export interface Controls {
  dir: { x: number; z: number } | null
  /** 按著跑步鍵。 */
  run: boolean
  /** 這一格剛按下互動鍵。 */
  press: boolean
  /** 互動鍵還按著。 */
  hold: boolean
  /** 原地對練時選了什麼。 */
  choice: 'attack' | 'defend' | null
  /** 選項選了第幾個。 */
  pick?: number | null
}

/** 要持續好幾格的一件事。update 回傳 true 就是做完了。 */
export interface Activity {
  update(dt: number, controls: Controls): boolean
}

/** 頭上的一行字。big 是數茶那種要大的字。 */
export interface Float { who: string; text: string; left: number; big?: boolean }
/** 系統提示；flash 加一就再亮一次。touch 是用手指玩的人看到的寫法，stick 是手機上有搖桿的人看到的，沒有就一樣。 */
export interface Hint { text: string; touch?: string; stick?: string; flash: number }
/** 畫面下方的按鍵。held 是按住了幾成。 */
export interface Prompt { label: string; held?: number }
/** 光點：可以做事的地方。at 是走過去要站的格子，over 是光點浮在哪裡（y 是離地多高）；near 是現在按下去就會做的那一個；must 是目前任務要做的，不是順便看看。 */
export interface Mark { at: Pt; over: { x: number; z: number; y: number }; near: boolean; must: boolean }
/** 燈籠照到的圈。hot 是正在判定；next 是馬上要變成多大；aside 是照著別處，不判定，不用畫圈。 */
export interface Ring { x: number; z: number; r: number; hot: boolean; next?: number; aside?: boolean }
/** 正在倒茶：倒進哪裡（世界座標），倒到幾成。 */
export interface Pour { x: number; z: number; k: number }
/** 要收、要倒的東西有幾個，做完幾個；畫成一排小圖。 */
export interface Tally { icon: 'cup' | 'leaf'; done: number; total: number }
/** 正在選。hint 是哪一項前面有小點。 */
export interface Choosing { ask: string; options: { text: string; hint: boolean }[] }
/** 吸氣吐氣的圓。size 是多大（0..1）；hold 是現在該按住；done 是做好幾次了。 */
export interface Breath { size: number; hold: boolean; done: number; times: number }
/** 原地對練的畫面：對手的動作描述，或這一下的結果。 */
export interface DrillPanel {
  tell: string
  result: string | null
  foe: DrillRound['foe']
  choice: Controls['choice']
  /** 這一回合撞到了。 */
  bumped: boolean
  /** 從選好開始過了幾秒；還沒選是 0。 */
  time: number
}

export interface DriveOptions {
  /** 指定速度，不看跑步鍵。 */
  pace?: number
  /** 不准走到這裡時，回傳要說的話。 */
  block?: (x: number, z: number, fromX: number, fromZ: number) => string | null
}

/** 進行中的步驟能用的東西，由 ActRun 提供。沒註明的欄位都是給畫面看的。 */
export interface ActFloor {
  readonly map: GameMap
  readonly flags: Flags
  readonly hero: Actor
  prompt: Prompt | null
  marks: Mark[]
  ring: Ring | null
  drill: DrillPanel | null
  pour: Pour | null
  breath: Breath | null
  choosing: Choosing | null
  tally: Tally | null
  /** 就地要維持多久，0..1；null 是不顯示。 */
  meter: number | null
  /** 畫面多暗，0..1。 */
  dark: number
  /** 還沒播出去的聲音。 */
  readonly sounds: string[]
  actor(who: string): Actor
  float(who: string, text: string, big?: boolean): void
  /** 頭上的話全部收起來。 */
  hush(): void
  show(...things: string[]): void
  /** 換上一句系統提示，null 是收起來。 */
  tell(text: string | null, touch?: string): void
  /** 讓玩家走一格。 */
  drive(dt: number, controls: Controls, options?: DriveOptions): void
  /** 讓玩家自己走到這一格，繞過站著的人。走不到回傳 false。 */
  walkTo(at: Pt): boolean
  /** 插進一串步驟，做完再回到現在這件事。 */
  perform(steps: Step[]): void
}

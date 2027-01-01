import type { Passage, PictureDef } from '../../content/acts/index.ts'
import type { EnemyPlacement, StoryTrigger } from '../../content/story/index.ts'
import type { Settings } from '../../core/index.ts'
import type { Hud } from '../../ui/index.ts'
import type { Field } from '../field.ts'
import type { Session } from '../session.ts'

/** 由 Game 統一處理的操作：自動行走開關、存檔、系統選單、背包、直接換章、重看拿到的圖。 */
export type Action = 'auto' | 'save' | 'system' | 'bag' | 'travel' | 'picture'

/**
 * 一個場面。同一時間只有一個在作用；黑幕中或選單開著時，update、interact、click 不會被呼叫。
 * 只有 allows 與 update 一定要寫，其餘用到才寫。
 */
export interface Mode {
  /** 這個場面裡可以做哪些共用操作。 */
  readonly allows: readonly Action[]
  /** 正在說話的人物，模型會動得比較明顯。 */
  readonly talking?: string | null
  /** 遊戲時間前進一格（1/60 秒）。 */
  update(dt: number): void
  /** 把人物與鏡頭放到該在的位置；沒寫就是主角站在 session.walker 的位置。 */
  place?(): void
  /** 每次繪製時更新這個場面自己的介面。 */
  draw?(): void
  /** 離開這個場面時，收掉自己的介面。 */
  exit?(): void
  /** 互動鍵（E、空白、Enter）。 */
  interact?(): void
  /** 點了畫面上的一點，單位是 CSS 像素。 */
  click?(x: number, y: number): void
  /** 方向鍵移動選項游標，-1 往前、1 往後；vertical 是上下鍵。黑幕中也會收到。 */
  moveCursor?(step: number, vertical?: boolean): void
  /** Esc。沒寫、或回傳 false，就是開系統選單。黑幕中也會收到。 */
  cancel?(): boolean | void
}

/** 場面能向 Game 要求的事。場面之間不互相引用，要換場面一律透過這裡。 */
export interface Director {
  readonly session: Session
  readonly field: Field
  readonly hud: Hud
  readonly settings: Settings
  readonly auto: boolean
  /** 黑幕中，正在換場面。 */
  readonly busy: boolean
  setAuto(on: boolean): void
  /** 播符合事件的劇情，播完做 then；沒有劇情可播時回傳 false，then 不會執行。 */
  play(trigger: StoryTrigger, then?: () => void): boolean
  /** 播一段指定的對白，播完回到走路，再做 then。 */
  say(passage: Passage, then: () => void): void
  /** 全螢幕看一張圖，看完回到走路，再做 then。 */
  show(picture: PictureDef, then: () => void): void
  /** 就地和一個人比武，打完回到走路，再做 then。 */
  duel(foe: string, match: string | undefined, then: (won: boolean) => void): void
  /** 拿到一樣隨身的東西。 */
  gain(...keepsakes: string[]): void
  /** 有人說了一句，記下來給玩家回看。speaker 是 null 就是旁白。 */
  heard(speaker: string | null, text: string): void
  /** 發一個聲音。 */
  sound(id: string): void
  /** 黑幕後開戰。 */
  fight(enemy: EnemyPlacement): void
  /** 立刻回到走路。 */
  walk(): void
  /** 黑幕後回到走路；change 在全黑、已經切回走路之後執行。 */
  cutToWalk(change: () => void): void
  /** 黑幕後進入第 index 章。 */
  travel(index: number): void
  /** 這一關結束，進入下一關；沒有下一關就是結束畫面。 */
  nextAct(): void
  /** 自動存檔；場面不允許或黑幕中會略過。 */
  save(): void
}

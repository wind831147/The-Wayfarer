import type { Pt, Tone } from '../maps/index.ts'

/** 旗標：劇情記下的事。值一律是文字，名稱與值見規格的 07-flags-items.md。 */
export type Flags = Record<string, string>
/** 面向：s 是面對鏡頭。 */
export type Face = 'n' | 'e' | 's' | 'w'
/** 長方形範圍：[西北角, 寬深]，單位是格。 */
export type Zone = [at: Pt, size: Pt]

/** 對白的一格。speaker 為角色 id；null 代表旁白與動作。 */
export interface Line {
  speaker: string | null
  text: string
  /** 表情，字要和規格裡括號內的一樣。 */
  face?: string
  /** 這些旗標都是這個值才說這一格，用來依條件換一句。 */
  when?: Flags
}

/** 一段對白，會停住操作。 */
export interface Passage {
  id: string
  lines: Line[]
}

/** 站在場上的人。 */
export interface Stand {
  /** 角色 id，同一關裡也用它來指這個人。 */
  who: string
  at: Pt
  face?: Face
  /** 手上提著亮著的燈籠。 */
  lamp?: boolean
}

/**
 * 一關裡依序發生的一件事。沒註明「等」的都是馬上做完、接著下一件。
 * 要加新的一種：這裡加型別 → act-run.ts 的 begin() 接上 → 需要持續好幾格的寫成一個 Activity。
 */
export type Step =
  /** 換目標文字；空字串是收起來。 */
  | { do: 'goal'; text: string }
  /** 播一段對白，等它播完。 */
  | { do: 'say'; passage: Passage }
  | { do: 'flag'; set: Flags }
  | { do: 'wait'; seconds: number }
  /** 場上的小物出現或消失。 */
  | { do: 'thing'; show?: string[]; hide?: string[] }
  /** 一個人照路線走。wait 是等他走到；leave 是走到之後離場。 */
  | { do: 'move'; who: string; stops: Pt[]; speed?: number; face?: Face; wait?: boolean; leave?: boolean }
  /** 直接換位置，黑幕中或看不到的時候用。 */
  | { do: 'put'; who: string; at: Pt; face?: Face; lamp?: boolean }
  /** 玩家自由走，等他走進範圍。 */
  | { do: 'reach'; zone: Zone }
  /** 依旗標二選一。 */
  | { do: 'when'; is: Flags; then: Step[]; else?: Step[] }

/** 場上的小物：茶盞、竹枝、翻倒的茶葉。只有樣子，不擋路。 */
export interface Thing {
  id: string
  kind: string
  at: Pt
  /** 一開始看不到，之後由步驟變出來。 */
  hidden?: boolean
}

/** 一關：同一張圖、同一個時刻。關與關之間會自動存檔，所以長的一關在換圖或換鏡頭的地方拆開。 */
export interface ActDef {
  id: string
  /** 只出現在存檔與開發畫面。 */
  title: string
  map: string
  /** 時刻與色調。 */
  tone: Tone
  /** 主角這一關的造型與開始的位置。 */
  hero: Stand
  cast: Stand[]
  things?: Thing[]
  /** 這一關可不可以跑。 */
  run?: boolean
  /** 緊接上一關，不用黑幕，主角與還在場上的人留在原地。只能用在同一張圖、同一個時刻。 */
  seamless?: boolean
  steps: Step[]
}

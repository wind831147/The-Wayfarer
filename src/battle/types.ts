import type { CharacterDef } from '../characters/index.ts'
import type { Bag, Stats } from '../items/index.ts'

/** attack、defend、flee、技能 id，或 item:<道具 id>。 */
export type Command = string
export type Side = 'hero' | 'enemy'
export type Result = 'win' | 'lose' | 'fled'

export type BattleEvent =
  | { kind: 'hit'; by: Side; damage: number; hp: number; strong: boolean; guarded: boolean; counter?: boolean }
  | { kind: 'guard' }
  | { kind: 'charge' }
  | { kind: 'brace' }
  /** 防住重擊，下一次攻擊加倍。 */
  | { kind: 'insight' }
  | { kind: 'skill'; name: string }
  | { kind: 'item'; name: string }
  | { kind: 'qi'; amount: number }
  | { kind: 'heal'; amount: number; hp: number }
  /** 敵人的行動被打斷。 */
  | { kind: 'broken' }
  /** 主角的兵器斷了。 */
  | { kind: 'snap' }
  /** 頭目變招，該回合不行動。 */
  | { kind: 'phase'; index: number; line: string }
  /** 比武：這一回合的結果，用一句話說。shout 是對手喊的話。 */
  | { kind: 'verdict'; text: string; shout: string | null }
  /** called 是時間到了喊停，沒有人倒下。 */
  | { kind: 'end'; result: Result; called?: boolean }

export interface Fighter { def: CharacterDef; stats: Stats; hp: number }

/** 開戰時主角的狀態；不給則以滿血的初始能力開戰。 */
export interface HeroState { stats: Stats; hp: number; skills: string[]; bag?: Bag; /** 開場幾口氣。 */ qi?: number }

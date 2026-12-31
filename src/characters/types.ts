import type { Drop, EquipSlot, Stats } from '../items/index.ts'

/** 敵人的行動預告，規則見 battle 模組。open 是重擊被接住後站不穩，只有比武會出現，不要寫進招式表。 */
export type Intent = 'strike' | 'charge' | 'heavy' | 'brace' | 'open'

/** 頭目的一個階段：體力比例降到 from 以下時進入，之後重複 pattern。 */
export interface BossPhase {
  from: number
  /** 打到第幾回合也會進入，不管剩多少體力。 */
  round?: number
  /** charge 之後必須接 heavy。 */
  pattern: Intent[]
  /** 進入階段時的旁白與外觀顏色（第一階段不需要）。 */
  line?: string
  color?: string
}

/**
 * 「看懂動作再出招」的對手：畫面只寫他做了什麼，不寫招式名，也不寫該怎麼辦。
 * 有這份資料的戰鬥只有攻擊、防禦與會的招式；主角先手，沒有看破、道具、逃跑、經驗。
 */
export interface BoutDef {
  /** 重擊倍率，取代 BALANCE 的。 */
  heavyPower?: number
  /** 重擊被接住，他下一回合站不穩：不出手，而且挨打的傷害乘上這個倍數。 */
  openPower: number
  /** 第幾次重擊打中起，傷害減半。不顯示。 */
  mercyFrom?: number
  /** 打到這一回合還沒分出勝負，他自己喊停，算他贏。 */
  limit?: number
  /** 每個動作的描述，玩家只看得到這一句。 */
  tells: Partial<Record<Intent, string>>
  /** 這一回合的結果：他做了什麼 → 玩家按了什麼。 */
  results: Partial<Record<Intent, { attack: string; defend: string }>>
  /** 打倒他的那一下，和被他一般攻擊打倒的那一下，改寫這兩句。 */
  won: string
  lost: string
  shouts: Partial<Record<BoutShout, string>>
}
/** 喊話的時機：開打、第一次蓄力、重擊打中、太早防禦、又太早防禦、重擊被防住、喊停。 */
export type BoutShout = 'open' | 'charge' | 'heavy' | 'early' | 'earlyAgain' | 'blocked' | 'limit'

export interface CharacterDef {
  id: string
  name: string
  role: 'player' | 'companion' | 'npc' | 'enemy'
  /** 一句話的剪影設計重點，畫 sprite 時的依據。 */
  silhouette: string
  /** size 為 [寬, 高]，單位是格：浮字的高度、點得到的範圍都照它算。有圖的人不看 color，只有對話框的色條用。 */
  appearance: { kind: 'block'; color: string; size: [number, number] }
  move: { walk: number; run: number }
  stats: Stats
  equipment: Partial<Record<EquipSlot, string>>
  /** 學會技能的等級。 */
  skills?: { id: string; level: number }[]
  /** 敵人專用：選擇蓄力與架盾的機率，其餘為普通攻擊。 */
  ai?: { charge: number; brace: number }
  /** 頭目專用：依固定招式行動，取代 ai；第一階段的 from 必須是 1。 */
  phases?: BossPhase[]
  /** 對手專用：只給動作描述的戰鬥。 */
  bout?: BoutDef
  /** 敵人專用：擊退後獲得的經驗。 */
  exp?: number
  /** 敵人專用：擊退後可能掉落的東西。 */
  drops?: Drop[]
}

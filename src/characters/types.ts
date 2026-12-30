import type { Drop, EquipSlot, Stats } from '../items/index.ts'

/** 敵人的行動預告，規則見 battle 模組。 */
export type Intent = 'strike' | 'charge' | 'heavy' | 'brace'

/** 頭目的一個階段：體力比例降到 from 以下時進入，之後重複 pattern。 */
export interface BossPhase {
  from: number
  /** charge 之後必須接 heavy。 */
  pattern: Intent[]
  /** 進入階段時的旁白與外觀顏色（第一階段不需要）。 */
  line?: string
  color?: string
}

export interface CharacterDef {
  id: string
  name: string
  role: 'player' | 'companion' | 'npc' | 'enemy'
  /** 一句話的剪影設計重點，畫 sprite 時的依據。 */
  silhouette: string
  /** 正式 sprite 完成前以色塊顯示；size 為 [寬, 高]，單位是格。 */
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
  /** 敵人專用：擊退後獲得的經驗。 */
  exp?: number
  /** 敵人專用：擊退後可能掉落的東西。 */
  drops?: Drop[]
}

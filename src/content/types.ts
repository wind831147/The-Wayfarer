export type EquipSlot = 'weapon' | 'body' | 'head' | 'accessory'

export interface Stats { hp: number; atk: number; def: number; spd: number }

/** 敵人的行動預告，規則見 battle.ts。 */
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
  /** 敵人專用：各自獨立判定的掉落物（裝備或道具 id）。 */
  drops?: { id: string; chance: number }[]
}

export interface EquipmentDef {
  id: string
  name: string
  slot: EquipSlot
  rarity: 'common' | 'rare' | 'epic' | 'legendary'
  modifiers: Partial<Stats>
  description: string
  /** 取得的章節，決定數值預算。 */
  chapter: 1 | 2 | 3 | 4
  /** 圖示主色。 */
  tint: string
}

/** talk 的 npc 為角色 id。 */
export type StoryTrigger = { on: 'enter' } | { on: 'waypoint'; name: string } | { on: 'exit' } | { on: 'talk'; npc: string }
  /** 開戰前、戰勝後；enemy 為敵人配置 id。 */
  | { on: 'battle'; enemy: string } | { on: 'win'; enemy: string }

export interface StoryBeat {
  id: string
  trigger: StoryTrigger
  /** 必須先播過的 beat id，用來讓 NPC 隨進度換台詞。 */
  requires?: string[]
  /** speaker 為角色 id；null 代表旁白。 */
  lines: { speaker: string | null; text: string }[]
}

export interface NpcPlacement {
  /** 角色 id。 */
  character: string
  at: [x: number, z: number]
}

export interface EnemyPlacement {
  /** 本章內唯一。 */
  id: string
  character: string
  at: [x: number, z: number]
  /** 觸發戰鬥的距離（格），預設約一格；守路的敵人可加大。 */
  reach?: number
}

export interface ChapterDef {
  id: string
  number: number
  title: string
  subtitle: string
  mapId: string
  /** 章節情感基調，作為美術、音樂、對白的共同依據。 */
  mood: string
  npcs: NpcPlacement[]
  /** 地圖上看得到的敵人，碰到就進入戰鬥；該地圖必須設定 arena。 */
  enemies: EnemyPlacement[]
  /** 頭目的敵人配置 id。擊退前出口不會開啟；擊退後永久消失。 */
  boss?: string
  beats: StoryBeat[]
}

export type EquipSlot = 'weapon' | 'body' | 'head' | 'accessory'

export interface Stats { hp: number; atk: number; def: number; spd: number }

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
  beats: StoryBeat[]
}

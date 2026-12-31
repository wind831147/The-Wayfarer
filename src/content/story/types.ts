import type { ActDef, Passage } from '../acts/index.ts'

/** talk 的 npc 為角色 id。 */
export type StoryTrigger = { on: 'enter' } | { on: 'waypoint'; name: string } | { on: 'exit' } | { on: 'talk'; npc: string }
  /** 開戰前、戰勝後；enemy 為敵人配置 id。 */
  | { on: 'battle'; enemy: string } | { on: 'win'; enemy: string }

export interface StoryBeat extends Passage {
  trigger: StoryTrigger
  /** 必須先播過的 beat id，用來讓 NPC 隨進度換台詞。 */
  requires?: string[]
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
  /** 早期的暫定章節：編號不重排，也不接在正式章節後面，只能從開發網址進去。 */
  draft?: boolean
  /** 章節情感基調，作為美術、音樂、對白的共同依據。 */
  mood: string
  npcs: NpcPlacement[]
  /** 地圖上看得到的敵人，碰到就進入戰鬥；該地圖必須設定 arena。 */
  enemies: EnemyPlacement[]
  /** 頭目的敵人配置 id。擊退前出口不會開啟；擊退後永久消失。 */
  boss?: string
  beats: StoryBeat[]
  /** 有這一欄的章節照一關一關走，上面的人物、敵人、段落都不用填。 */
  acts?: ActDef[]
  /** 最後一關做完，全黑畫面上的那一行字。 */
  ending?: string
}

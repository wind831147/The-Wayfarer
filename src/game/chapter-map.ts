import { MAPS } from '../content/maps/index.ts'
import type { ChapterDef, EnemyPlacement, NpcPlacement } from '../content/types.ts'
import { GameMap } from '../world/game-map.ts'
import { findPath } from '../world/pathfinding.ts'
import type { Pt } from '../world/types.ts'
import type { Walker } from './walker.ts'

const TALK_RANGE = 1.6

/** 建立章節地圖，並讓 NPC 佔住所在的格子。 */
export function buildChapterMap(chapter: ChapterDef): GameMap {
  const map = new GameMap(MAPS[chapter.mapId], [...chapter.npcs, ...chapter.enemies].map((n) => n.at))
  for (const npc of chapter.npcs) map.occupy(npc.at, npc.character)
  return map
}

/** 對話距離內最近的 NPC；隔著懸崖不算。 */
export function npcInRange(walker: Walker, npcs: NpcPlacement[]): NpcPlacement | null {
  const y = walker.map.heightAt(walker.x, walker.z)
  let best: NpcPlacement | null = null
  let bestDist = TALK_RANGE
  for (const npc of npcs) {
    const x = npc.at[0] + 0.5
    const z = npc.at[1] + 0.5
    const dist = Math.hypot(x - walker.x, z - walker.z)
    if (dist <= bestDist && Math.abs(walker.map.heightAt(x, z) - y) < 0.6) {
      best = npc
      bestDist = dist
    }
  }
  return best
}

/** 略大於 1，站到隔壁格就算碰到。 */
const CONTACT_RANGE = 1.05

/** 走到身邊而觸發戰鬥的敵人。 */
export function enemyTouched(walker: Walker, enemies: EnemyPlacement[]): EnemyPlacement | null {
  const y = walker.map.heightAt(walker.x, walker.z)
  return enemies.find(({ at: [x, z], reach = CONTACT_RANGE }) => Math.hypot(x + 0.5 - walker.x, z + 0.5 - walker.z) < reach && Math.abs(walker.map.heightAt(x + 0.5, z + 0.5) - y) < 0.6) ?? null
}

/** NPC 四周離角色最近、站得到的格子。 */
export function cellBeside(walker: Walker, npc: NpcPlacement): Pt | null {
  let best: Pt | null = null
  let bestLength = Infinity
  const [x, z] = npc.at
  const y = walker.map.heightAt(x + 0.5, z + 0.5)
  for (const cell of [[x, z + 1], [x - 1, z], [x + 1, z], [x, z - 1]] as Pt[]) {
    if (!walker.map.walkable(...cell) || Math.abs(walker.map.heightAt(cell[0] + 0.5, cell[1] + 0.5) - y) >= 0.6) continue
    const length = findPath(walker.map, walker.cell, cell)?.length ?? Infinity
    if (length < bestLength) {
      best = cell
      bestLength = length
    }
  }
  return best
}

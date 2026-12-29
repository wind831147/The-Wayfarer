import { expect, it } from 'vitest'
import { CHARACTERS } from '../src/content/characters.ts'
import { EQUIPMENT } from '../src/content/equipment.ts'
import { ITEMS } from '../src/content/items.ts'
import { MAPS } from '../src/content/maps/index.ts'
import { CHAPTERS } from '../src/content/story.ts'

it('索引鍵與 id 一致', () => {
  for (const table of [CHARACTERS, EQUIPMENT, ITEMS, MAPS]) for (const [key, def] of Object.entries(table)) expect(def.id).toBe(key)
})

it('角色身上的裝備存在且欄位正確', () => {
  for (const c of Object.values(CHARACTERS)) {
    for (const [slot, id] of Object.entries(c.equipment)) expect(EQUIPMENT[id]?.slot, `${c.id}.${slot}`).toBe(slot)
  }
})

it('章節編號連續，並引用存在的地圖、景點與角色', () => {
  const beatIds = new Set<string>()
  CHAPTERS.forEach((ch, i) => {
    expect(ch.number).toBe(i + 1)
    const map = MAPS[ch.mapId]
    expect(map, ch.mapId).toBeDefined()
    for (const npc of ch.npcs) expect(CHARACTERS[npc.character], npc.character).toBeDefined()
    expect(new Set(ch.npcs.map((n) => n.character)).size).toBe(ch.npcs.length)
    for (const beat of ch.beats) {
      expect(beatIds.has(beat.id), `重複的 beat id ${beat.id}`).toBe(false)
      beatIds.add(beat.id)
      const { trigger } = beat
      if (trigger.on === 'waypoint') expect(map.waypoints.some((w) => w.name === trigger.name), trigger.name).toBe(true)
      if (trigger.on === 'battle' || trigger.on === 'win') expect(ch.enemies.some((e) => e.id === trigger.enemy), trigger.enemy).toBe(true)
      if (trigger.on === 'talk') expect(ch.npcs.some((n) => n.character === trigger.npc), trigger.npc).toBe(true)
      expect(beat.lines.length, beat.id).toBeGreaterThan(0)
      for (const line of beat.lines) if (line.speaker) expect(CHARACTERS[line.speaker], line.speaker).toBeDefined()
    }
  })
})

it('requires 只引用存在的 beat，且不會互相卡死', () => {
  const beats = CHAPTERS.flatMap((c) => c.beats)
  const unlocked = new Set<string>()
  for (let changed = true; changed;) {
    changed = false
    for (const b of beats) {
      if (unlocked.has(b.id) || !(b.requires ?? []).every((id) => unlocked.has(id))) continue
      unlocked.add(b.id)
      changed = true
    }
  }
  expect(beats.filter((b) => !unlocked.has(b.id)).map((b) => b.id)).toEqual([])
})

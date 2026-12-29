import { expect, it } from 'vitest'
import { CHARACTERS } from '../src/content/characters.ts'
import { EQUIPMENT } from '../src/content/equipment.ts'
import { MAPS } from '../src/content/maps/index.ts'
import { CHAPTERS } from '../src/content/story.ts'

it('索引鍵與 id 一致', () => {
  for (const table of [CHARACTERS, EQUIPMENT, MAPS]) for (const [key, def] of Object.entries(table)) expect(def.id).toBe(key)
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
    for (const beat of ch.beats) {
      expect(beatIds.has(beat.id), `重複的 beat id ${beat.id}`).toBe(false)
      beatIds.add(beat.id)
      const { trigger } = beat
      if (trigger.on === 'waypoint') expect(map.waypoints.some((w) => w.name === trigger.name), trigger.name).toBe(true)
      for (const line of beat.lines) if (line.speaker) expect(CHARACTERS[line.speaker], line.speaker).toBeDefined()
    }
  })
})

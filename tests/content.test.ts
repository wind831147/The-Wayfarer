import { describe, expect, it } from 'vitest'
import { CHARACTERS } from '../src/characters/index.ts'
import { MAPS } from '../src/content/maps/index.ts'
import type { ActDef, Step } from '../src/content/acts/index.ts'
import { GameMap, type Pt, reachable } from '../src/content/maps/index.ts'
import { CHAPTERS, KEEPSAKES } from '../src/content/story/index.ts'
import { EQUIPMENT, ITEMS } from '../src/items/index.ts'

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
  // 暫定的四季自己編號，不和正式章節接在一起
  for (const list of [CHAPTERS.filter((c) => !c.draft), CHAPTERS.filter((c) => c.draft)]) expect(list.map((c) => c.number)).toEqual(list.map((_, i) => i + 1))
  CHAPTERS.forEach((ch) => {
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

/** 一關裡所有的步驟，連分岔與調查點裡面的都攤平。 */
function* flatten(steps: Step[]): Generator<Step> {
  for (const s of steps) {
    yield s
    if (s.do === 'when') yield* flatten([...s.then, ...(s.else ?? [])])
    if (s.do === 'points') yield* flatten([...s.points.flatMap((p) => p.steps), ...Object.values(s.tally ?? {}).flat()])
    if (s.do === 'drill') yield* flatten([...s.spill, ...s.clean])
  }
}
/** 這一步會讓人站上去的格子。 */
const feet = (s: Step): Pt[] => {
  switch (s.do) {
    case 'move': return s.stops
    case 'put': return [s.at]
    case 'points': return s.points.flatMap((p) => (p.at ? [p.at] : []))
    case 'follow': return [...s.route, ...s.stops.flatMap((stop) => (stop.kind === 'lantern' ? [stop.at, stop.back] : [stop.at]))]
    case 'race': return [...s.route, ...s.calls]
    case 'count': return s.spots.map((p) => p.at)
    default: return []
  }
}

const ACTS: ActDef[] = CHAPTERS.flatMap((c) => c.acts ?? [])
it('關的 id 不重複', () => {
  expect(new Set(ACTS.map((a) => a.id)).size).toBe(ACTS.length)
})
describe.each(ACTS.map((act) => ({ act, id: act.id })))('關卡 $id', ({ act }) => {
  const steps = [...flatten(act.steps)]

  it('地圖、角色、小物、隨身物都存在', () => {
    expect(MAPS[act.map], act.map).toBeDefined()
    const people = [act.hero, ...act.cast].map((s) => s.who)
    for (const who of people) expect(CHARACTERS[who], who).toBeDefined()
    const things = new Set((act.things ?? []).map((t) => t.id))
    for (const s of steps) {
      if ('who' in s) expect(people, `${s.do} ${s.who}`).toContain(s.who)
      if (s.do === 'say') for (const { speaker } of s.passage.lines) if (speaker) expect(CHARACTERS[speaker], speaker).toBeDefined()
      if (s.do === 'thing') for (const id of [...(s.show ?? []), ...(s.hide ?? [])]) expect(things, id).toContain(id)
      if (s.do === 'gain') expect(KEEPSAKES[s.keepsake], s.keepsake).toBeDefined()
      if (s.do === 'points') for (const id of s.need) expect(s.points.map((p) => p.id), id).toContain(id)
    }
  })

  it('每個站位都走得到', () => {
    const map = new GameMap(MAPS[act.map])
    const seen = reachable(map, act.hero.at)
    for (const at of [...act.cast.filter((c) => !c.unseen).map((c) => c.at), ...steps.flatMap(feet)]) expect(seen.has(map.idx(...at)), `${at}`).toBe(true)
  })
})

it('小人圖只從硯盒掉出來：不管先看硯盒還是先看藥包，都是看完硯盒馬上看圖', () => {
  const act = ACTS.find((a) => a.id === 'c1-02')!
  const all = [...flatten(act.steps)]
  const box = all.flatMap((s) => (s.do === 'points' ? s.points : [])).find((p) => p.id === 'box')!
  const inside = [...flatten(box.steps)].map((s) => s.do)
  expect(all.filter((s) => s.do === 'picture')).toHaveLength(1)
  expect(inside.filter((d) => ['press', 'picture', 'gain'].includes(d))).toEqual(['press', 'picture', 'gain'])
})

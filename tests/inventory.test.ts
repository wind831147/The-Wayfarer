import { describe, expect, it } from 'vitest'
import { CHARACTERS } from '../src/content/characters.ts'
import { EQUIPMENT } from '../src/content/equipment.ts'
import { ITEMS } from '../src/content/items.ts'
import { createRng } from '../src/core/random.ts'
import { Battle } from '../src/game/battle.ts'
import { Inventory, rollDrops } from '../src/game/inventory.ts'
import { Progress } from '../src/game/progress.ts'

const { hero, thornling } = CHARACTERS

/** 與 equipment-design skill 的預算表一致。 */
const BUDGET = { common: [3, 5, 8, 12], rare: [5, 8, 12, 17], epic: [7, 11, 16, 23], legendary: [Infinity, 15, 21, 30] }

it.each(Object.values(EQUIPMENT))('$name 符合數值預算', ({ rarity, chapter, slot, modifiers }) => {
  const points = Object.entries(modifiers).map(([k, v]) => [k, k === 'hp' ? v / 5 : v] as const)
  const budget = BUDGET[rarity][chapter - 1]
  expect(points.reduce((sum, [, v]) => sum + v, 0)).toBe(budget)
  expect(-points.reduce((sum, [, v]) => sum + Math.min(0, v), 0)).toBeLessThanOrEqual(budget / 3)
  const share = (keys: string[]) => points.reduce((sum, [k, v]) => sum + (keys.includes(k) ? v : 0), 0)
  if (slot === 'weapon') expect(share(['atk'])).toBeGreaterThanOrEqual(budget / 2)
  if (slot === 'body' || slot === 'head') expect(share(['def', 'hp'])).toBeGreaterThanOrEqual(budget / 2)
})

it('掉落物都存在，且只有敵人會掉', () => {
  for (const c of Object.values(CHARACTERS)) {
    if (c.role !== 'enemy') expect(c.drops).toBeUndefined()
    for (const d of c.drops ?? []) {
      expect(ITEMS[d.id] ?? EQUIPMENT[d.id], d.id).toBeDefined()
      expect(d.chance).toBeGreaterThan(0)
      expect(d.chance).toBeLessThanOrEqual(1)
    }
  }
})

describe('Inventory', () => {
  it('道具會累加，裝備不重複，用完就消失', () => {
    const inv = new Inventory()
    inv.add('spring-nectar')
    inv.add('spring-nectar')
    expect(inv.bag).toEqual({ 'spring-nectar': 2 })
    expect(inv.add('spring-straw-hat')).toBe(true)
    expect(inv.add('spring-straw-hat')).toBe(false)
    expect([inv.take('spring-nectar'), inv.take('spring-nectar'), inv.take('spring-nectar')]).toEqual([true, true, false])
    expect(inv.bag).toEqual({})
  })

  it('換裝會取代同部位，比較值等於實際變化', () => {
    const p = new Progress(hero)
    p.inventory.add('spring-thorn-whip')
    const diff = p.inventory.compare('spring-thorn-whip')
    const before = p.stats
    p.toggleGear('spring-thorn-whip')
    expect(diff).toEqual({ atk: 3, def: -1 })
    expect(p.stats).toEqual({ ...before, atk: before.atk + 3, def: before.def - 1 })
    p.toggleGear('spring-thorn-whip')
    expect(p.inventory.equipped.weapon).toBeUndefined()
    expect(hero.equipment.weapon).toBe('traveler-staff') // 不可改到角色原始資料
  })

  it('脫下加體力的裝備時，體力不會超過上限，也不能靠穿脫補血', () => {
    const p = new Progress(hero)
    p.inventory.add('spring-silk-knot')
    p.toggleGear('spring-silk-knot')
    expect([p.hp, p.stats.hp]).toEqual([100, 115])
    p.rest()
    p.toggleGear('spring-silk-knot')
    expect(p.hp).toBe(100)
  })

  it('不能裝備沒有的東西', () => {
    const inv = new Inventory()
    inv.toggle('spring-moss-mail')
    expect(inv.equipped).toEqual({})
  })

  it('已持有的裝備不再掉落', () => {
    const inv = new Inventory()
    expect(rollDrops(thornling, inv, () => 0)).toContain('spring-thorn-whip')
    inv.add('spring-thorn-whip')
    expect(rollDrops(thornling, inv, () => 0)).not.toContain('spring-thorn-whip')
    expect(rollDrops(thornling, inv, () => 0.99)).toEqual([])
  })
})

describe('使用道具', () => {
  it('平時：受傷才能喝花蜜，春茶不能用', () => {
    const p = new Progress(hero)
    p.inventory.add('spring-nectar')
    p.inventory.add('spring-tea')
    expect(p.useItem('spring-nectar')).toBe(false)
    p.hp = 70
    expect(p.useItem('spring-tea')).toBe(false)
    expect(p.useItem('spring-nectar')).toBe(true)
    expect([p.hp, p.inventory.bag]).toEqual([100, { 'spring-tea': 1 }])
  })

  it('戰鬥中：消耗一回合並扣除背包', () => {
    const p = new Progress(hero)
    p.inventory.add('spring-nectar')
    p.inventory.add('spring-tea')
    const b = new Battle(hero, thornling, () => 0.5, { stats: p.stats, hp: 40, skills: p.skills, bag: p.inventory.bag })
    expect(b.act('item:spring-tea').map((e) => e.kind)).toEqual(['item', 'qi', 'hit'])
    expect(b.qi).toBe(4)
    expect(b.act('item:spring-nectar').map((e) => e.kind)).toEqual(['item', 'heal', 'hit'])
    expect(p.inventory.bag).toEqual({})
    expect(b.act('item:spring-nectar')).toEqual([])
  })
})

it('湊齊第一章最好的裝備後，一直按攻擊仍不是可靠的打法', () => {
  let wins = 0
  for (let seed = 0; seed < 400; seed++) {
    const p = new Progress(hero)
    for (const id of ['spring-thorn-whip', 'spring-moss-mail', 'spring-straw-hat', 'spring-silk-knot']) {
      p.inventory.add(id)
      p.toggleGear(id)
    }
    p.rest()
    const b = new Battle(hero, CHARACTERS.mossback, createRng(seed), { stats: p.stats, hp: p.hp, skills: p.skills })
    while (!b.result) b.act('attack')
    if (b.result === 'win') wins++
  }
  expect(wins / 400).toBeLessThan(0.8)
})

it('每件裝備與道具都有取得來源', () => {
  const sources = new Set(Object.values(CHARACTERS).flatMap((c) => [...Object.values(c.equipment), ...(c.drops ?? []).map((d) => d.id)]))
  expect([...Object.keys(EQUIPMENT), ...Object.keys(ITEMS)].filter((id) => !sources.has(id))).toEqual([])
})

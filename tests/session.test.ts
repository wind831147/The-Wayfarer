import { describe, expect, it, vi } from 'vitest'
import { Session } from '../src/app/session.ts'
import { CHAPTERS } from '../src/content/story/index.ts'
import { parseSave, type SaveData } from '../src/save/index.ts'

const [spring] = CHAPTERS
const foe = (id: string) => spring.enemies.find((e) => e.id === id)!
/** 經過寫出與檢查的存檔，和玩家重開網頁拿到的一樣。 */
const saved = (patch: Partial<SaveData> = {}): SaveData => parseSave(JSON.stringify({ ...new Session().snapshot(), ...patch }))!

describe('進入一章', () => {
  it('新的旅程從第一章起點開始，敵人全在、出口有頭目擋著', () => {
    const s = new Session()
    expect(s.chapter).toBe(spring)
    expect(s.walker.cell).toEqual(s.tour.map.recipe.spawn)
    expect(s.enemies).toEqual(spring.enemies)
    expect(s.guard).toBe(foe('guardian'))
  })

  it('讀檔回到原來的位置、景點與剩下的敵人', () => {
    const s = new Session()
    s.restore(saved({ at: [21, 18], level: 3, hp: 42, seen: ['ch1-enter'], visited: ['櫻川木橋'], defeated: ['road'] }))
    expect(s.walker.cell).toEqual([21, 18])
    expect([...s.tour.visited]).toEqual([1])
    expect(s.enemies.map((e) => e.id)).toEqual(['stairs', 'guardian', 'meadow'])
    expect([s.progress.level, s.progress.hp]).toEqual([3, 42])
    expect(s.story.seen).toEqual(new Set(['ch1-enter']))
  })

  it('存檔位置走不到時回到起點', () => {
    const s = new Session()
    s.restore(saved({ at: [6, 11] })) // 房子裡
    expect(s.walker.cell).toEqual(s.tour.map.recipe.spawn)
  })

  it('讀檔時正站在敵人旁邊，先不算碰到', () => {
    const s = new Session()
    s.restore(saved({ at: [36, 19] }))
    expect(s.escaped).toBe(foe('road'))
  })

  it('打倒過的頭目不再出現，其他敵人離開再回來會重新出現', () => {
    const s = new Session()
    s.restore(saved({ defeated: spring.enemies.map((e) => e.id), cleared: ['ch1'] }))
    expect(s.enemies).toEqual([])
    s.enter(1)
    s.enter(0)
    expect(s.enemies.map((e) => e.id)).toEqual(['stairs', 'road', 'meadow'])
    expect(s.guard).toBeNull()
  })

  it('重新開始會清掉上一輪的一切', () => {
    const s = new Session()
    const fresh = s.snapshot()
    s.restore(saved({ level: 5, seen: ['ch1-enter'], visited: ['櫻川木橋'], defeated: ['road'], cleared: ['ch1'] }))
    s.restore(null)
    expect({ ...s.snapshot(), savedAt: 0 }).toEqual({ ...fresh, savedAt: 0 })
  })
})

it('存出再讀回，內容完全相同', () => {
  const s = new Session()
  s.restore(saved({ at: [21, 18], level: 2, exp: 3, hp: 50, bag: { 'spring-nectar': 2 }, seen: ['ch1-enter'], visited: ['初春村口', '櫻川木橋'], defeated: ['stairs'], cleared: ['ch1'] }))
  const first = s.snapshot()
  const again = new Session()
  again.restore(parseSave(JSON.stringify(first)))
  expect({ ...again.snapshot(), savedAt: 0 }).toEqual({ ...first, savedAt: 0 })
})

describe('戰鬥結果', () => {
  it('打贏：敵人退場、拿到戰利品與經驗，升級時體力全滿', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0) // 全部掉落
    const s = new Session()
    s.progress.exp = 10
    const spoils = s.win(foe('road'), 12)
    vi.restoreAllMocks()
    expect(spoils).toEqual({ exp: 16, loot: ['spring-tea', 'spring-moss-mail', 'spring-straw-hat'], levels: 1, learned: ['renew'], opened: false })
    expect(s.enemies).not.toContain(foe('road'))
    expect(s.progress.hp).toBe(s.progress.stats.hp)
    expect(s.progress.inventory.bag).toEqual({ 'spring-tea': 1 })
    expect(s.snapshot().defeated).toEqual(['road'])
  })

  it('打贏頭目：出口開啟並記住', () => {
    const s = new Session()
    expect(s.win(foe('guardian'), 50).opened).toBe(true)
    expect(s.guard).toBeNull()
    expect(s.snapshot().cleared).toEqual(['ch1'])
  })

  it('逃跑：帶傷留在原地，敵人還在，而且暫時不再開戰', () => {
    const s = new Session()
    const at = s.walker.cell
    s.flee(foe('road'), 33)
    expect([s.progress.hp, s.walker.cell, s.escaped]).toEqual([33, at, foe('road')])
    expect(s.enemies).toContain(foe('road'))
  })

  it('打輸：回到離敵人最近的休息處，沒去過任何景點就回起點', () => {
    const s = new Session()
    s.progress.hp = 1
    s.lose(foe('guardian'))
    expect([s.walker.cell, s.progress.hp]).toEqual([s.tour.map.recipe.spawn, s.progress.stats.hp])
    s.tour.visited.add(0).add(4)
    s.lose(foe('guardian'))
    expect(s.walker.cell).toEqual([42, 20])
  })

  it('戰鬥用掉的道具直接從背包扣', () => {
    const s = new Session()
    expect(s.heroState.bag).toBe(s.progress.inventory.bag)
  })
})

it('自動行走：景點 → 其餘敵人 → 頭目 → 出口，受傷先休息', () => {
  const s = new Session()
  const { waypoints, exit } = s.tour.map.recipe
  for (const [i, w] of waypoints.entries()) {
    expect(s.autoTarget()).toEqual(w.at)
    s.tour.visited.add(i)
  }
  expect(s.autoTarget()).toEqual(foe('stairs').at)
  s.progress.hp = 10
  expect(s.autoTarget()).toEqual([38, 6]) // 離樓梯最近的景點
  s.progress.rest()
  for (const id of ['stairs', 'road', 'meadow']) s.win(foe(id), 100)
  expect(s.autoTarget()).toEqual(foe('guardian').at)
  s.win(foe('guardian'), 100)
  expect(s.autoTarget()).toEqual(exit)
})

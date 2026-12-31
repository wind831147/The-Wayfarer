import { describe, expect, it, vi } from 'vitest'
import { Session } from '../src/app/session.ts'
import { expToNext } from '../src/characters/index.ts'
import { EQUIPMENT } from '../src/items/index.ts'
import { parseSave, type SaveData } from '../src/save/index.ts'
import { CHAPTERS, foe, GEAR, ITEM, SKILL } from './support/tiny-world.ts'

// 用測試專用的小世界，不受正式內容影響
vi.mock('../src/characters/characters.ts', () => import('./support/tiny-world.ts'))
vi.mock('../src/content/maps/recipes/index.ts', () => import('./support/tiny-world.ts'))
vi.mock('../src/content/story/story.ts', () => import('./support/tiny-world.ts'))

/** 經過寫出與檢查的存檔，和玩家重開網頁拿到的一樣。 */
const saved = (patch: Partial<SaveData> = {}): SaveData => parseSave(JSON.stringify({ ...new Session().snapshot(), ...patch }))!
const ids = (s: Session) => s.enemies.map((e) => e.id)

describe('進入一章', () => {
  it('新的旅程從第一章起點開始，敵人全在、出口有頭目擋著', () => {
    const s = new Session()
    expect(s.chapter).toBe(CHAPTERS[0])
    expect(s.walker.cell).toEqual([2, 6])
    expect(ids(s)).toEqual(['north', 'gate', 'south'])
    expect(s.guard).toBe(foe('gate'))
  })

  it('讀檔回到原來的位置、景點與剩下的敵人', () => {
    const s = new Session()
    s.restore(saved({ at: [12, 5], level: 3, hp: 42, seen: ['arrive'], visited: ['井邊'], defeated: ['north'] }))
    expect(s.walker.cell).toEqual([12, 5])
    expect([...s.tour.visited]).toEqual([1])
    expect(ids(s)).toEqual(['gate', 'south'])
    expect([s.progress.level, s.progress.hp]).toEqual([3, 42])
    expect(s.story.seen).toEqual(new Set(['arrive']))
  })

  it('存檔位置走不到時回到起點', () => {
    const s = new Session()
    s.restore(saved({ at: [2, 10] })) // 石頭上
    expect(s.walker.cell).toEqual([2, 6])
  })

  it('讀檔時正站在敵人旁邊，先不算碰到', () => {
    const s = new Session()
    s.restore(saved({ at: [15, 2] }))
    expect(s.escaped).toBe(foe('north'))
  })

  it('打倒過的頭目不再出現，其他敵人離開再回來會重新出現', () => {
    const s = new Session()
    s.restore(saved({ defeated: ['north', 'gate', 'south'], cleared: ['t1'] }))
    expect(s.enemies).toEqual([])
    s.enter(1)
    s.enter(0)
    expect(ids(s)).toEqual(['north', 'south'])
    expect(s.guard).toBeNull()
  })

  it('重新開始會清掉上一輪的一切', () => {
    const s = new Session()
    const fresh = s.snapshot()
    s.restore(saved({ level: 5, seen: ['arrive'], visited: ['井邊'], defeated: ['north'], cleared: ['t1'] }))
    s.restore(null)
    expect({ ...s.snapshot(), savedAt: 0 }).toEqual({ ...fresh, savedAt: 0 })
  })
})

it('存出再讀回，內容完全相同', () => {
  // 要和原本的存檔比。兩次存出的互比，漏存的東西兩邊都沒有，永遠相同
  const data = saved({
    chapter: 't1', at: [12, 5], level: 2, exp: 3, hp: 50, gear: [GEAR], equipped: { [EQUIPMENT[GEAR].slot]: GEAR }, bag: { [ITEM]: 2 },
    seen: ['arrive'], visited: ['樹下', '井邊'], defeated: ['north', 'gate'], cleared: ['t1'],
  })
  const s = new Session()
  s.restore(data)
  expect({ ...s.snapshot(), savedAt: 0 }).toEqual({ ...data, savedAt: 0 })

  const acting = saved({ chapter: 't3', act: 'noon', at: [6, 6], flags: { met: '是', other: '贏' } })
  s.restore(acting)
  expect({ ...s.snapshot(), savedAt: 0 }).toEqual({ ...acting, savedAt: 0 })
})

describe('戰鬥結果', () => {
  it('打贏：敵人退場、拿到戰利品與經驗，升級時體力全滿', () => {
    const s = new Session()
    s.progress.exp = expToNext(1) - 1
    expect(s.win(foe('north'), 12)).toEqual({ exp: 5, loot: [ITEM, GEAR], levels: 1, learned: [SKILL], opened: false })
    expect(ids(s)).toEqual(['gate', 'south'])
    expect(s.progress.hp).toBe(s.progress.stats.hp)
    const { bag, gear, defeated } = s.snapshot()
    expect([bag, gear, defeated]).toEqual([{ [ITEM]: 1 }, [GEAR], ['north']])
  })

  it('打贏頭目：出口開啟並記住', () => {
    const s = new Session()
    expect(s.win(foe('gate'), 50).opened).toBe(true)
    expect(s.guard).toBeNull()
    expect(s.snapshot().cleared).toEqual(['t1'])
  })

  it('逃跑：帶傷留在原地，敵人還在，而且暫時不再開戰', () => {
    const s = new Session()
    const at = s.walker.cell
    s.flee(foe('north'), 33)
    expect([s.progress.hp, s.walker.cell, s.escaped]).toEqual([33, at, foe('north')])
    expect(s.enemies).toContain(foe('north'))
  })

  it('打輸：回到離敵人最近的休息處，沒去過任何景點就回起點', () => {
    const s = new Session()
    s.progress.hp = 1
    s.lose(foe('north'))
    expect([s.walker.cell, s.progress.hp]).toEqual([[2, 6], s.progress.stats.hp])
    s.tour.visited.add(0).add(1)
    s.lose(foe('north'))
    expect(s.walker.cell).toEqual([12, 2])
  })

  it('戰鬥用掉的道具直接從背包扣', () => {
    const s = new Session()
    expect(s.heroState.bag).toBe(s.progress.inventory.bag)
  })
})

it('自動行走：景點 → 其餘敵人 → 頭目 → 出口，受傷先休息', () => {
  const s = new Session()
  const next = () => s.autoTarget()
  expect(next()).toEqual([6, 6])
  s.tour.visited.add(0)
  expect(next()).toEqual([12, 2])
  s.tour.visited.add(1)
  expect(next()).toEqual(foe('north').at)
  s.progress.hp = 10
  expect(next()).toEqual([12, 2]) // 離敵人最近的景點
  s.progress.rest()
  s.win(foe('north'), 100)
  expect(next()).toEqual(foe('south').at)
  s.win(foe('south'), 100)
  expect(next()).toEqual(foe('gate').at)
  s.win(foe('gate'), 100)
  expect(next()).toEqual([21, 6])
})

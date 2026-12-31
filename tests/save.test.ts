import { describe, expect, it, vi } from 'vitest'
import { CHARACTERS, Progress } from '../src/characters/index.ts'
import { defaultSettings, type KeyValue, loadSettings, saveSettings } from '../src/core/index.ts'
import { EQUIPMENT, ITEMS, type EquipSlot } from '../src/items/index.ts'
import { parseSave, SAVE_VERSION, type SaveData, SaveStore } from '../src/save/index.ts'
import { MAPS, SKILL } from './support/tiny-world.ts'

// 用測試專用的小世界，不受正式內容影響
vi.mock('../src/characters/characters.ts', () => import('./support/tiny-world.ts'))
vi.mock('../src/content/maps/recipes/index.ts', () => import('./support/tiny-world.ts'))
vi.mock('../src/content/story/story.ts', () => import('./support/tiny-world.ts'))

class Memory implements KeyValue {
  data = new Map<string, string>()
  getItem(k: string) { return this.data.get(k) ?? null }
  setItem(k: string, v: string) { this.data.set(k, v) }
  removeItem(k: string) { this.data.delete(k) }
}
class Blocked implements KeyValue {
  getItem(): string { throw new Error('blocked') }
  setItem(): void { throw new Error('full') }
  removeItem(): void {}
}

/** 某個部位的任一件裝備。 */
const gearOf = (slot: EquipSlot) => Object.keys(EQUIPMENT).find((id) => EQUIPMENT[id].slot === slot)!
const [WEAPON, BODY] = [gearOf('weapon'), gearOf('body')]
const [ITEM, OTHER] = Object.keys(ITEMS)
const save: SaveData = {
  version: SAVE_VERSION, savedAt: 1000, chapter: 't1', at: [12, 5], level: 3, exp: 7, hp: 42,
  gear: [WEAPON, BODY], equipped: { weapon: WEAPON, body: BODY },
  bag: { [ITEM]: 2 }, seen: ['arrive'], visited: ['井邊'], defeated: ['north'], cleared: ['t1'],
}
const parse = (patch: Record<string, unknown>) => parseSave(JSON.stringify({ ...save, ...patch }))

describe('存檔', () => {
  it('寫入再讀出完全相同', () => {
    const store = new SaveStore(new Memory())
    expect(store.load()).toEqual({ status: 'empty' })
    expect(store.write(save)).toBe(true)
    expect(store.load()).toEqual({ status: 'ok', data: save })
  })

  it('壞檔與未來版本不會當成空白，並保留備份', () => {
    for (const text of ['{壞掉', '[]', 'null', '{}', JSON.stringify({ ...save, version: SAVE_VERSION + 1 }), JSON.stringify({ ...save, version: 0 }), JSON.stringify({ ...save, chapter: 'gone' })]) {
      const memory = new Memory()
      memory.setItem('four-seasons:save', text)
      const store = new SaveStore(memory)
      expect(store.load(), text).toEqual({ status: 'broken' })
      store.write(save)
      expect(memory.getItem('four-seasons:save-backup')).toBe(text)
    }
  })

  it('已移除的內容只略過該項', () => {
    const data = parse({ gear: [WEAPON, 'gone'], equipped: { weapon: 'gone', body: WEAPON }, bag: { gone: 3, [OTHER]: 1 }, visited: ['消失的橋', '井邊'], defeated: ['gone'] })!
    expect(data.gear).toEqual([WEAPON])
    expect(data.equipped).toEqual({ weapon: WEAPON }) // 依裝備本身的部位歸位
    expect(data.bag).toEqual({ [OTHER]: 1 })
    expect(data.visited).toEqual(['井邊'])
    expect(data.defeated).toEqual([])
  })

  it('讀得懂還沒有頭目紀錄的舊存檔', () => {
    expect(parse({ cleared: undefined })?.cleared).toEqual([])
  })

  it('數值異常時退回合理範圍', () => {
    const data = parse({ level: -5, exp: 'x', hp: null, at: [999, 'y'], bag: { [OTHER]: 1e9, [ITEM]: -1 } })!
    expect([data.level, data.exp]).toEqual([1, 0])
    expect(data.at).toEqual([MAPS.field.size[0] - 1, MAPS.field.spawn[1]])
    expect(data.bag).toEqual({ [OTHER]: 99 })
    const p = new Progress(CHARACTERS.hero)
    p.restore(data)
    expect(p.hp).toBe(p.stats.hp)
  })

  it('瀏覽器禁止儲存時不會讓遊戲當掉', () => {
    for (const storage of [null, new Blocked()]) {
      const store = new SaveStore(storage)
      expect(['empty', 'broken']).toContain(store.load().status)
      expect(store.write(save)).toBe(false)
    }
  })

  it('還原進度後與存檔互不影響，重新開始會清空', () => {
    const def = { ...CHARACTERS.hero, equipment: { weapon: WEAPON } }
    const p = new Progress(def)
    const data = structuredClone(save)
    p.restore(data)
    expect([p.level, p.exp, p.hp, p.skills]).toEqual([3, 7, 42, [SKILL]])
    p.inventory.take(ITEM)
    p.toggleGear(BODY)
    expect(data).toEqual(save)
    p.restore()
    expect([p.level, p.inventory.gear, p.inventory.bag, p.hp]).toEqual([1, [WEAPON], {}, p.stats.hp])
    p.toggleGear(WEAPON)
    expect(def.equipment.weapon).toBe(WEAPON) // 角色資料是共用的，不能被改到
  })
})

describe('設定', () => {
  it('可存取，壞掉的欄位退回預設', () => {
    const m = new Memory()
    expect(loadSettings(m, true).quality).toBe('medium')
    saveSettings(m, { quality: 'low', text: 'fast', blur: 'off' })
    expect(loadSettings(m, false)).toEqual({ quality: 'low', text: 'fast', blur: 'off' })
    m.setItem('four-seasons:settings', '{"quality":"ultra","text":"instant"}')
    expect(loadSettings(m, false)).toEqual({ ...defaultSettings(false), text: 'instant' })
    for (const bad of ['null', '{', '3']) {
      m.setItem('four-seasons:settings', bad)
      expect(loadSettings(m, false)).toEqual(defaultSettings(false))
    }
    expect(loadSettings(new Blocked(), false)).toEqual(defaultSettings(false))
    expect(loadSettings(null, false)).toEqual(defaultSettings(false))
  })
})

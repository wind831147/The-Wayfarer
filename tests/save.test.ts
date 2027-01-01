import { describe, expect, it, vi } from 'vitest'
import { CHARACTERS, Progress } from '../src/characters/index.ts'
import { defaultSettings, easier, type KeyValue, loadSettings, saveSettings } from '../src/core/index.ts'
import { EQUIPMENT, ITEMS, type EquipSlot } from '../src/items/index.ts'
import { BACKUP_KEY, packSave, parseSave, REPLACED_KEY, SAVE_KEY, SAVE_VERSION, type SaveData, SaveStore, unpackSave } from '../src/save/index.ts'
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
  bag: { [ITEM]: 2 }, act: null, flags: { met: '是' }, seen: ['arrive'], visited: ['井邊'], defeated: ['north'], cleared: ['t1'],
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
      memory.setItem(SAVE_KEY, text)
      const store = new SaveStore(memory)
      expect(store.load(), text).toEqual({ status: 'broken' })
      store.write(save)
      expect(memory.getItem(BACKUP_KEY)).toBe(text)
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

  it('讀得懂還沒有頭目、關卡、旗標紀錄的舊存檔', () => {
    const { cleared, act, flags } = parse({ cleared: undefined, act: undefined, flags: undefined })!
    expect([cleared, act, flags]).toEqual([[], null, {}])
  })

  it('關卡與旗標：關卡不見了就從那一章的第一關開始，壞掉的旗標略過', () => {
    expect(parse({ chapter: 't3', act: 'noon' })?.act).toBe('noon')
    expect(parse({ chapter: 't3', act: 'gone' })?.act).toBe('dawn')
    expect(parse({ chapter: 't1', act: 'noon' })?.act).toBeNull()
    expect(parse({ flags: { met: '是', count: 3, bad: null } })?.flags).toEqual({ met: '是' })
    expect(parse({ flags: ['met'] })?.flags).toEqual({})
  })

  it('四季原型的舊存檔不讀也不動', () => {
    const memory = new Memory()
    memory.setItem('four-seasons:save', JSON.stringify(save))
    const store = new SaveStore(memory)
    expect(store.load()).toEqual({ status: 'empty' })
    store.write(save)
    expect(memory.getItem('four-seasons:save')).toBe(JSON.stringify(save))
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
  it('電腦跑不動時一次調低一項，到最省為止', () => {
    const best = defaultSettings(false)
    expect(easier(best, 2)).toEqual({ quality: 'medium' })
    // 一般螢幕的高與中一樣，直接到低
    expect(easier(best, 1)).toEqual({ quality: 'low' })
    expect(easier({ ...best, quality: 'low' }, 1)).toEqual({ blur: 'off' })
    expect(easier({ ...best, quality: 'low', blur: 'off' }, 1)).toBeNull()
  })

  it('可存取，壞掉的欄位退回預設', () => {
    const m = new Memory()
    expect(loadSettings(m, true).quality).toBe('medium')
    saveSettings(m, { quality: 'low', text: 'fast', blur: 'off', sound: 'off' })
    expect(loadSettings(m, false)).toEqual({ quality: 'low', text: 'fast', blur: 'off', sound: 'off' })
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

describe('搬移進度', () => {
  const packed = packSave(save)
  const code = packed.split('\n')[1]

  it('複製再貼上完全相同；夾著別的字、中間被換行也讀得懂', () => {
    for (const text of [packed, code, `小明 下午 3:20\n${packed}\n收到`, code.replace(/.{40}/g, '$&\n'), ` ${code}\u200b `]) expect(unpackSave(text), text).toEqual({ data: save })
  })

  it('空白、不是我們的文字，說得出是哪一種', () => {
    for (const text of ['', '  \n\t', '\u200b']) expect(unpackSave(text)).toEqual({ problem: 'empty' })
    for (const text of ['早安', 'https://example.test/', '{"version":1}', JSON.stringify(save)]) expect(unpackSave(text)).toEqual({ problem: 'other' })
  })

  it('不管從哪裡截斷、改掉哪一個字，都不會當成好的', () => {
    for (let i = 5; i < code.length; i++) expect(unpackSave(code.slice(0, i)), `留前 ${i} 個字`).toEqual({ problem: 'broken' })
    for (let i = 5; i < code.length; i++) expect(unpackSave(`${code.slice(0, i)}${code[i] === 'x' ? 'y' : 'x'}${code.slice(i + 1)}`), `改第 ${i} 個字`).toHaveProperty('problem')
  })

  it('比較新的遊戲存的：請玩家先更新，不會默默從頭開始', () => {
    const from = (patch: object) => unpackSave(packSave({ ...save, ...patch }))
    expect(from({ version: SAVE_VERSION + 1 })).toEqual({ problem: 'newer' })
    expect(from({ chapter: 'later' })).toEqual({ problem: 'newer' })
    expect(from({ chapter: 't3', act: 'later' })).toEqual({ problem: 'newer' })
    expect(from({ chapter: 't3', act: 'noon' })).toHaveProperty('data.act', 'noon')
  })

  it('內容經過同樣的檢查：不認得的裝備不會帶進來', () => {
    expect(unpackSave(packSave({ ...save, gear: [WEAPON, 'gone'] }))).toHaveProperty('data.gear', [WEAPON])
  })

  it('換上時留一份備份，按錯了可以換回來，再按一次又換過去', () => {
    const store = new SaveStore(new Memory())
    const other = { ...save, level: 9 }
    store.write(save)
    expect(store.replaced).toBeNull()
    expect(store.replace(other)).toBe(true)
    expect([store.load(), store.replaced]).toEqual([{ status: 'ok', data: other }, save])
    expect(store.swapBack()).toBe(true)
    expect([store.load(), store.replaced]).toEqual([{ status: 'ok', data: save }, other])
  })

  it('備份存不進去就不換，原本的存檔不動', () => {
    const memory = new Memory()
    const store = new SaveStore(memory)
    store.write(save)
    const before = memory.getItem(SAVE_KEY)
    const put = memory.setItem.bind(memory)
    memory.setItem = (key, text) => { if (key === REPLACED_KEY) throw new Error('full'); put(key, text) }
    expect(store.replace({ ...save, level: 9 })).toBe(false)
    expect(memory.getItem(SAVE_KEY)).toBe(before)
    expect(new SaveStore(new Blocked()).replace(save)).toBe(false)
    expect(new SaveStore(null).swapBack()).toBe(false)
  })
})

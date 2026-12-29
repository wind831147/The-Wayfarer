import { describe, expect, it } from 'vitest'
import { CHARACTERS } from '../src/content/characters.ts'
import { MAPS } from '../src/content/maps/index.ts'
import { defaultSettings, loadSettings, saveSettings } from '../src/core/settings.ts'
import type { KeyValue } from '../src/core/storage.ts'
import { Progress } from '../src/game/progress.ts'
import { parseSave, SAVE_VERSION, SaveStore, type SaveData } from '../src/game/save.ts'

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

const save: SaveData = {
  version: SAVE_VERSION, savedAt: 1000, chapter: 'ch1', at: [21, 18], level: 3, exp: 7, hp: 42,
  gear: ['traveler-staff', 'spring-moss-mail'], equipped: { weapon: 'traveler-staff', body: 'spring-moss-mail' },
  bag: { 'spring-nectar': 2 }, seen: ['ch1-enter'], visited: ['櫻川木橋'], defeated: ['stairs'], cleared: ['ch1'],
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
    const data = parse({ gear: ['traveler-staff', 'gone'], equipped: { weapon: 'gone', body: 'traveler-staff' }, bag: { gone: 3, 'spring-tea': 1 }, visited: ['消失的橋', '櫻川木橋'], defeated: ['gone'] })!
    expect(data.gear).toEqual(['traveler-staff'])
    expect(data.equipped).toEqual({ weapon: 'traveler-staff' }) // 依裝備本身的部位歸位
    expect(data.bag).toEqual({ 'spring-tea': 1 })
    expect(data.visited).toEqual(['櫻川木橋'])
    expect(data.defeated).toEqual([])
  })

  it('讀得懂還沒有頭目紀錄的舊存檔', () => {
    expect(parse({ cleared: undefined })?.cleared).toEqual([])
  })

  it('數值異常時退回合理範圍', () => {
    const data = parse({ level: -5, exp: 'x', hp: null, at: [999, 'y'], bag: { 'spring-tea': 1e9, 'spring-nectar': -1 } })!
    expect([data.level, data.exp]).toEqual([1, 0])
    expect(data.at).toEqual([MAPS.spring.size[0] - 1, MAPS.spring.spawn[1]])
    expect(data.bag).toEqual({ 'spring-tea': 99 })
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
    const p = new Progress(CHARACTERS.hero)
    const data = structuredClone(save)
    p.restore(data)
    expect([p.level, p.exp, p.hp, p.skills]).toEqual([3, 7, 42, ['disrupt', 'renew']])
    p.inventory.take('spring-nectar')
    p.toggleGear('spring-moss-mail')
    expect(data).toEqual(save)
    p.restore()
    expect([p.level, p.inventory.gear, p.inventory.bag, p.hp]).toEqual([1, ['traveler-staff'], {}, 100])
    p.toggleGear('traveler-staff')
    expect(CHARACTERS.hero.equipment.weapon).toBe('traveler-staff')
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

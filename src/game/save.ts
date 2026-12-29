import { EQUIPMENT } from '../content/equipment.ts'
import { ITEMS } from '../content/items.ts'
import { MAPS } from '../content/maps/index.ts'
import { CHAPTERS } from '../content/story.ts'
import type { EquipSlot } from '../content/types.ts'
import type { KeyValue } from '../core/storage.ts'
import type { Bag } from './inventory.ts'

const KEY = 'four-seasons:save'
const BACKUP_KEY = 'four-seasons:save-backup'

/** 欄位意義改變時加一，並在 MIGRATIONS 補上轉換。只新增可省略的欄位則不用。 */
export const SAVE_VERSION = 1

export interface SaveData {
  version: number
  savedAt: number
  chapter: string
  at: [x: number, z: number]
  level: number
  exp: number
  hp: number
  gear: string[]
  equipped: Partial<Record<EquipSlot, string>>
  bag: Bag
  /** 播過的劇情 beat id。 */
  seen: string[]
  /** 本章造訪過的景點名稱。 */
  visited: string[]
  /** 本章已擊退的敵人配置 id。 */
  defeated: string[]
  /** 頭目已被擊退的章節 id；第一版存檔可能沒有。 */
  cleared: string[]
}

type Raw = Record<string, unknown>

/** MIGRATIONS[n] 把第 n 版轉成第 n+1 版。 */
const MIGRATIONS: Record<number, (data: Raw) => Raw> = {}

const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)
const strings = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((s): s is string => typeof s === 'string'))] : [])
const integer = (v: unknown, min: number, max: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.floor(v))) : fallback

/**
 * 解析存檔。結構無法辨識時回傳 null；
 * 內容引用到已移除的裝備、景點等，只略過該項，不讓整份存檔報廢。
 */
export function parseSave(text: string): SaveData | null {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return null
  }
  if (!isObject(raw) || typeof raw.version !== 'number') return null
  let data = raw
  let { version } = raw
  while (version !== SAVE_VERSION) {
    // 找不到轉換方式：可能是未來版本，或版本號本身壞掉
    if (version > SAVE_VERSION || !(version in MIGRATIONS)) return null
    data = MIGRATIONS[version](data)
    version++
  }
  const chapter = CHAPTERS.find((c) => c.id === data.chapter)
  if (!chapter) return null
  const map = MAPS[chapter.mapId]
  const gear = strings(data.gear).filter((id) => id in EQUIPMENT)
  const equipped: SaveData['equipped'] = {}
  if (isObject(data.equipped)) {
    for (const id of Object.values(data.equipped)) if (typeof id === 'string' && gear.includes(id)) equipped[EQUIPMENT[id].slot] = id
  }
  const bag: Bag = {}
  if (isObject(data.bag)) {
    for (const [id, n] of Object.entries(data.bag)) {
      const count = integer(n, 0, 99, 0)
      if (id in ITEMS && count) bag[id] = count
    }
  }
  const at = Array.isArray(data.at) ? data.at : []
  return {
    version: SAVE_VERSION,
    savedAt: integer(data.savedAt, 0, Number.MAX_SAFE_INTEGER, 0),
    chapter: chapter.id,
    at: [integer(at[0], 0, map.size[0] - 1, map.spawn[0]), integer(at[1], 0, map.size[1] - 1, map.spawn[1])],
    level: integer(data.level, 1, 99, 1),
    exp: integer(data.exp, 0, 1e6, 0),
    hp: integer(data.hp, 1, 1e6, 1e6),
    gear, equipped, bag,
    seen: strings(data.seen),
    visited: strings(data.visited).filter((name) => map.waypoints.some((w) => w.name === name)),
    defeated: strings(data.defeated).filter((id) => chapter.enemies.some((e) => e.id === id)),
    cleared: strings(data.cleared).filter((id) => CHAPTERS.some((c) => c.id === id)),
  }
}

export type LoadResult = { status: 'ok'; data: SaveData } | { status: 'empty' } | { status: 'broken' }

export class SaveStore {
  private readonly storage: KeyValue | null

  constructor(storage: KeyValue | null) {
    this.storage = storage
  }

  load(): LoadResult {
    try {
      const text = this.storage?.getItem(KEY)
      if (!text) return { status: 'empty' }
      const data = parseSave(text)
      if (data) return { status: 'ok', data }
      // 讀不懂的存檔先備份，之後的新存檔才不會把它蓋掉
      this.storage?.setItem(BACKUP_KEY, text)
      return { status: 'broken' }
    } catch {
      return { status: 'broken' }
    }
  }

  /** 寫入失敗（空間不足、瀏覽器禁止）時回傳 false。 */
  write(data: SaveData): boolean {
    if (!this.storage) return false
    try {
      this.storage.setItem(KEY, JSON.stringify(data))
      return true
    } catch {
      return false
    }
  }
}

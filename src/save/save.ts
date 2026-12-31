import type { ProgressData } from '../characters/index.ts'
import { MAPS } from '../content/maps/index.ts'
import type { Flags } from '../content/acts/index.ts'
import { CHAPTERS } from '../content/story/index.ts'
import type { KeyValue } from '../core/index.ts'
import { type Bag, EQUIPMENT, ITEMS } from '../items/index.ts'

/** 四季原型的存檔在 four-seasons:save，內容對不上，所以另開一個位置；舊的留著，不讀也不刪。 */
export const SAVE_KEY = 'bu-huan-ke:save'
export const BACKUP_KEY = 'bu-huan-ke:save-backup'
/** 搬移進度時被換掉的那一份。 */
export const REPLACED_KEY = 'bu-huan-ke:save-replaced'

/** 欄位意義改變時加一，並在 MIGRATIONS 補上轉換。只新增可省略的欄位則不用。 */
export const SAVE_VERSION = 1

export interface SaveData extends ProgressData {
  version: number
  savedAt: number
  chapter: string
  at: [x: number, z: number]
  /** 播過的劇情 beat id。 */
  seen: string[]
  /** 目前在哪一關；沒有分關的章節是 null。讀檔一律從那一關的開頭接著玩。 */
  act: string | null
  /** 進這一關之前記下的旗標。 */
  flags: Flags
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
  // 那一關改名或拿掉了，就從這一章的第一關開始
  const act = chapter.acts?.find((a) => a.id === data.act) ?? chapter.acts?.[0]
  const map = MAPS[act?.map ?? chapter.mapId]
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
    act: act?.id ?? null,
    flags: isObject(data.flags) ? Object.fromEntries(Object.entries(data.flags).filter((f): f is [string, string] => typeof f[1] === 'string')) : {},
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
      const text = this.storage?.getItem(SAVE_KEY)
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
    return this.put(SAVE_KEY, JSON.stringify(data))
  }

  /** 換成從別處搬來的進度，原本的留一份。備份存不進去就不換。 */
  replace(data: SaveData): boolean {
    const now = this.get(SAVE_KEY)
    return (!now || this.put(REPLACED_KEY, now)) && this.write(data)
  }

  /** 搬移時被換掉的那一份；沒有或讀不懂是 null。 */
  get replaced(): SaveData | null {
    const text = this.get(REPLACED_KEY)
    return text ? parseSave(text) : null
  }

  /** 和搬移時被換掉的那一份對調，所以按錯了還能再換回來。 */
  swapBack(): boolean {
    const { replaced } = this
    return !!replaced && this.replace(replaced)
  }

  private get(key: string): string | null {
    try {
      return this.storage?.getItem(key) ?? null
    } catch {
      return null
    }
  }

  private put(key: string, text: string): boolean {
    if (!this.storage) return false
    try {
      this.storage.setItem(key, text)
      return true
    } catch {
      return false
    }
  }
}

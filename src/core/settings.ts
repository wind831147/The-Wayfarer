import type { KeyValue } from './storage.ts'

const KEY = 'four-seasons:settings'

export const CHOICES = {
  quality: ['high', 'medium', 'low'],
  text: ['normal', 'fast', 'instant'],
  blur: ['on', 'off'],
  sound: ['on', 'off'],
} as const

export type Settings = { [K in keyof typeof CHOICES]: (typeof CHOICES)[K][number] }

export function defaultSettings(touch: boolean): Settings {
  return { quality: touch ? 'medium' : 'high', text: 'normal', blur: 'on', sound: 'on' }
}

/** 逐項檢查，壞掉的欄位退回預設值。 */
export function loadSettings(storage: KeyValue | null, touch: boolean): Settings {
  const settings = defaultSettings(touch)
  try {
    const raw: unknown = JSON.parse(storage?.getItem(KEY) ?? '{}')
    if (typeof raw !== 'object' || raw === null) return settings
    const data = raw as Record<string, unknown>
    for (const key of Object.keys(CHOICES) as (keyof Settings)[]) {
      if ((CHOICES[key] as readonly unknown[]).includes(data[key])) Object.assign(settings, { [key]: data[key] })
    }
  } catch { /* 設定壞掉就用預設值 */ }
  return settings
}

export function saveSettings(storage: KeyValue | null, settings: Settings): void {
  try {
    storage?.setItem(KEY, JSON.stringify(settings))
  } catch { /* 存不進去時，設定只在這次有效 */ }
}

/** 電腦跑不動時，下一步把哪一項調低；已經最省就是 null。ratio 是螢幕的像素倍率：一般螢幕的高與中畫的點一樣多，中等於沒降。 */
export function easier({ quality, blur }: Settings, ratio: number): Partial<Settings> | null {
  if (quality !== 'low') return { quality: quality === 'high' && ratio > 1 ? 'medium' : 'low' }
  return blur === 'on' ? { blur: 'off' } : null
}

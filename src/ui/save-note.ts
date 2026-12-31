import { CHAPTERS } from '../content/story/index.ts'
import type { SaveData } from '../save/index.ts'

/** 一份進度玩到哪裡、什麼時候存的。 */
export function describeSave({ chapter, act, level, savedAt }: SaveData): string {
  const ch = CHAPTERS.find((c) => c.id === chapter)!
  // 照關卡走的章節沒有等級，寫停在哪一關
  const stop = ch.acts?.find((a) => a.id === act)?.title ?? `${level} 級`
  const when = new Date(savedAt).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  // 日期和時間不拆成兩行
  return `${ch.title}・${ch.subtitle}　${stop}　${when.replaceAll(' ', '\u00a0')}`
}

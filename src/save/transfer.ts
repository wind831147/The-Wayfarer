import { CHAPTERS } from '../content/story/index.ts'
import { parseSave, SAVE_VERSION, type SaveData } from './save.ts'

/** 搬移用的格式。以後要改寫法就換一個數字，舊的照樣讀得懂。 */
const FORMAT = 1
const PIECE = /BHK(\d+)\.([\w-]+)\.([0-9a-f]{8})/

/** 看得出有沒有少一截或被改過；不是用來防作弊。 */
function check(text: string): string {
  let sum = 0x811c9dc5
  for (let i = 0; i < text.length; i++) sum = Math.imul(sum ^ text.charCodeAt(i), 0x01000193)
  return (sum >>> 0).toString(16).padStart(8, '0')
}

/** 把進度寫成一段文字，可以用任何聊天軟體傳給自己。 */
export function packSave(data: SaveData): string {
  const bytes = new TextEncoder().encode(JSON.stringify(data))
  const body = btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
  return `《不還客》的進度，整段複製，到另一邊貼上：\nBHK${FORMAT}.${body}.${check(body)}`
}

/** 讀不懂的原因：空的、不是我們的、少一截或被改過、來自比較新的遊戲。 */
export type Unreadable = 'empty' | 'other' | 'broken' | 'newer'

/** 只讀懂、檢查，不動到現在的存檔。前後夾著別的字、中間被換行都沒關係。 */
export function unpackSave(text: string): { data: SaveData } | { problem: Unreadable } {
  const packed = text.replace(/[\s\u200b\ufeff]+/g, '')
  if (!packed) return { problem: 'empty' }
  const found = PIECE.exec(packed)
  if (!found) return { problem: /BHK\d/.test(packed) ? 'broken' : 'other' }
  const [, format, body, sum] = found
  if (check(body) !== sum) return { problem: 'broken' }
  if (Number(format) > FORMAT) return { problem: 'newer' }
  try {
    const json = new TextDecoder().decode(Uint8Array.from(atob(body.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0)))
    const data = parseSave(json)
    // 平常讀檔遇到不認得的關卡會從頭開始；搬移時要說清楚，免得玩家以為進度不見了
    const raw = JSON.parse(json) as Partial<SaveData> | null
    const chapter = CHAPTERS.find((c) => c.id === raw?.chapter)
    if (Number(raw?.version) > SAVE_VERSION || (raw?.chapter && !chapter) || (raw?.act && !chapter?.acts?.some((a) => a.id === raw.act))) return { problem: 'newer' }
    return data ? { data } : { problem: 'broken' }
  } catch {
    return { problem: 'broken' }
  }
}

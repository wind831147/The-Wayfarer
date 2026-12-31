/** 到底了就停住：連按同一個方向一定停在同一個，不用看著畫面選。 */
export const along = <T>(row: readonly T[], from: T, step: number): T => row[Math.min(row.length - 1, Math.max(0, row.indexOf(from) + Math.sign(step)))]

/** 往上或往下移到畫面上緊鄰的那一個；columns 由左到右，每一欄由上到下。那個方向沒有東西就留在原地。 */
export const updown = <T>(columns: readonly (readonly T[])[], from: T, step: number): T => {
  const column = columns.find((c) => c.includes(from))
  return column?.[column.indexOf(from) + Math.sign(step)] ?? from
}

/** 一格一格排滿 across 欄的清單，拆成一欄一欄。 */
export const intoColumns = <T>(list: readonly T[], across: number): T[][] => Array.from({ length: across }, (_, i) => list.filter((_, n) => n % across === i))

/**
 * 從 from 往 step 的方向找下一個能用的選項；最多找一圈，都不能用就留在原地。
 * 分出勝負後指令會全部不能用，沒有上限的話整頁會卡死。
 */
export function nextUsable<T>(list: readonly T[], from: T, step: number, usable: (item: T) => boolean): T {
  let i = list.indexOf(from)
  for (let tried = 0; tried < list.length; tried++) {
    i = (i + step + list.length) % list.length
    if (usable(list[i])) return list[i]
  }
  return from
}

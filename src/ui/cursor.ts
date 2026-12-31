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

/** localStorage 的最小介面，方便測試替換。 */
export type KeyValue = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** 瀏覽器禁止儲存（隱私模式、封鎖 cookie）時，連讀取屬性都可能丟例外。 */
export function browserStorage(): KeyValue | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

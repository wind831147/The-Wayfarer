import { describe, expect, it } from 'vitest'
import { nextUsable } from '../src/ui/cursor.ts'

/** 檢查太多次就是停不下來，用例外擋住，不要真的把測試卡死。 */
const limited = (usable: (item: string) => boolean) => {
  let calls = 0
  return (item: string) => { if (++calls > 100) throw new Error('停不下來'); return usable(item) }
}
const list = ['攻擊', '防禦', '道具', '逃跑']

describe('指令游標', () => {
  it('往前往後都會繞回來，並跳過不能用的', () => {
    expect(nextUsable(list, '防禦', 1, limited((c) => c !== '道具'))).toBe('逃跑')
    expect(nextUsable(list, '攻擊', -1, limited((c) => c !== '逃跑'))).toBe('道具')
    expect(nextUsable(list, '逃跑', 1, limited(() => true))).toBe('攻擊')
  })

  it('分出勝負後全部不能用，游標留在原地，不會卡死', () => {
    expect(nextUsable(list, '防禦', 1, limited(() => false))).toBe('防禦')
    expect(nextUsable(list, '防禦', -1, limited(() => false))).toBe('防禦')
  })

  it('原本的選項已經不在清單裡，也找得到下一個', () => {
    expect(nextUsable(list, '不見了', 1, limited(() => true))).toBe('攻擊')
    expect(nextUsable([], '不見了', 1, limited(() => true))).toBe('不見了')
  })
})

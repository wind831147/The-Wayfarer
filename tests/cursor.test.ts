import { describe, expect, it } from 'vitest'
import { along, intoColumns, nextUsable, updown } from '../src/ui/cursor.ts'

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

describe('大場比武與招式頁的上下左右', () => {
  const grand = [['招式', '破勢', '防禦'], ['攻擊']]

  it('上下只在同一欄裡走，走到底就停住', () => {
    expect(updown(grand, '防禦', -1)).toBe('破勢')
    expect(updown([['招式', '防禦'], ['攻擊']], '招式', 1)).toBe('防禦')
    expect(updown(grand, '招式', -1)).toBe('招式')
    expect(updown(grand, '防禦', 1)).toBe('防禦')
    expect([updown(grand, '攻擊', 1), updown(grand, '攻擊', -1)]).toEqual(['攻擊', '攻擊'])
  })

  it.each([[3, '丁', '戊'], [4, '戊', '己'], [1, '乙', '丙']])('一列 %i 欄：往下到正下方那一格；下面沒有就不動', (across, below, right) => {
    const list = ['甲', '乙', '丙', '丁', '戊', '己']
    const page = intoColumns(list, across)
    expect(updown(page, '甲', 1)).toBe(below)
    expect(updown(page, below, -1)).toBe('甲')
    expect(updown(page, '己', 1)).toBe('己')
    // 左右照原本的順序，會接到下一列
    expect(along(list, below, 1)).toBe(right)
  })

  it('左右走到底就停住', () => {
    expect([along(['甲', '乙'], '乙', 1), along(['甲', '乙'], '甲', -1), along(['甲', '乙'], '甲', 1)]).toEqual(['乙', '甲', '乙'])
  })
})

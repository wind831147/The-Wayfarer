import { describe, expect, it } from 'vitest'
import { makeRoom } from '../src/render/room.ts'

/** 挪完以後，腳與頭在畫面第幾個像素。 */
const after = (room: { top: number; bottom: number }, height: number, feet: number, head: number) => {
  const raised = makeRoom(room, height, [{ feet: feet / height, head: head / height }])
  return { feet: feet - raised * height, head: head - raised * height }
}

describe('面板讓出來的地方', () => {
  it('本來就露得出來，畫面不動', () => {
    expect(makeRoom({ top: 0, bottom: 500 }, 720, [{ feet: 0.5, head: 0.3 }])).toBe(0)
  })

  it('下方有面板：往上挪到腳露出來', () => {
    expect(after({ top: 0, bottom: 400 }, 720, 480, 330).feet).toBeLessThan(400)
  })

  it('下方的面板太高：頭不會頂出畫面', () => {
    expect(after({ top: 0, bottom: 60 }, 720, 480, 330).head).toBeGreaterThan(40)
  })

  it('上面有紙條、下面有按鈕：兩邊都露得出來，頭上還放得下一句話', () => {
    // 667×320 的手機：紙條到 88，按鈕從 186 開始，人高 58
    const { feet, head } = after({ top: 88, bottom: 210 }, 320, 245, 187)
    expect(feet).toBeLessThan(210)
    expect(head).toBeGreaterThanOrEqual(88 + 40)
  })

  it('頭被上面的紙條蓋住：往下挪', () => {
    expect(after({ top: 90, bottom: 300 }, 390, 200, 80).head).toBeGreaterThan(90 + 40)
  })
})

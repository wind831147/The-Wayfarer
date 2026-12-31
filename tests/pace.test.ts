import { describe, expect, it } from 'vitest'
import { Pace } from '../src/core/pace.ts'

/** 用這個格數跑幾秒，數它說了幾次該降。 */
const run = (pace: Pace, fps: number, seconds: number, steady = true) => {
  let asked = 0
  for (let i = 0; i < fps * seconds; i++) if (pace.tick(1 / fps, steady)) asked++
  return asked
}

describe('量每秒格數', () => {
  it('跑得動就不動畫質；省電模式的 30 格也不算慢', () => {
    const pace = new Pace()
    expect(run(pace, 60, 60)).toBe(0)
    expect(run(pace, 30, 60)).toBe(0)
  })

  it('一直太慢才降，降完重新量過才會再降', () => {
    const pace = new Pace()
    expect(run(pace, 20, 6)).toBe(0)
    expect(run(pace, 20, 2)).toBe(1)
    expect(run(pace, 20, 5)).toBe(0)
    expect(run(pace, 20, 3)).toBe(1)
  })

  it('中間頓一下不算', () => {
    const pace = new Pace()
    for (let i = 0; i < 10; i++) expect(run(pace, 60, 5) + run(pace, 8, 1)).toBe(0)
  })

  it('黑幕與暫停不算', () => {
    const pace = new Pace()
    for (let i = 0; i < 10; i++) expect(run(pace, 15, 5) + run(pace, 15, 1, false)).toBe(0)
  })

  it('玩家自己選了畫質就不再改', () => {
    const pace = new Pace()
    pace.stop()
    expect(run(pace, 10, 60)).toBe(0)
  })
})

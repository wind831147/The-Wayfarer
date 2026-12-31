import { afterEach, describe, expect, it, vi } from 'vitest'
import { startLoop } from '../src/core/loop.ts'

/** 在更新率 hz 的螢幕上跑幾秒，數各跑了幾次。 */
function run(hz: number, seconds: number, fps?: number) {
  let next: FrameRequestCallback = () => {}
  let [updates, renders] = [0, 0]
  const start = performance.now()
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => { next = f; return 0 })
  startLoop(() => { updates++ }, () => { renders++ }, fps === undefined ? undefined : () => fps)
  for (let i = 1; i <= hz * seconds; i++) next(start + (i * 1000) / hz)
  return { updates: updates / seconds, renders: renders / seconds }
}

describe('每一格', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  it('沒有限制時，螢幕更新幾次就畫幾次，遊戲速度不變', () => {
    for (const hz of [60, 120]) {
      const { updates, renders } = run(hz, 10)
      expect(renders).toBe(hz)
      expect(Math.abs(updates - 60)).toBeLessThan(0.5)
    }
  })

  it('限制 30 格時，各種螢幕都畫 30 格，遊戲速度不變', () => {
    for (const hz of [30, 60, 120]) {
      const { updates, renders } = run(hz, 10, 30)
      expect(Math.abs(renders - 30)).toBeLessThan(0.5)
      expect(Math.abs(updates - 60)).toBeLessThan(0.5)
    }
  })
})

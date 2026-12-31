import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Sounds } from '../src/ui/sounds.ts'

/** 只記狀態的假音效裝置。 */
let device: { state: string; made: number }
let win: EventTarget

beforeEach(() => {
  device = { state: 'none', made: 0 }
  win = new EventTarget()
  vi.stubGlobal('window', win)
  vi.stubGlobal('AudioContext', class {
    constructor() { device.made++; device.state = 'suspended' }
    get state() { return device.state }
    resume() { device.state = 'running'; return Promise.resolve() }
    suspend() { device.state = 'suspended'; return Promise.resolve() }
  })
})
afterEach(() => { vi.unstubAllGlobals() })

const touch = (type = 'pointerup') => win.dispatchEvent(new Event(type))

it('玩家碰過畫面才建立，而且只建一次', () => {
  const sounds = new Sounds()
  sounds.resume()
  expect(device.made).toBe(0)
  touch('pointerdown')
  touch()
  expect(device).toEqual({ state: 'running', made: 1 })
})

it('切走時安靜，回來恢復', () => {
  const sounds = new Sounds()
  touch()
  sounds.sleep()
  expect(device.state).toBe('suspended')
  sounds.resume()
  expect(device.state).toBe('running')
})

it('被來電搶走以後，下一次碰到畫面就恢復', () => {
  new Sounds()
  touch()
  device.state = 'interrupted'
  touch()
  expect(device.state).toBe('running')
})

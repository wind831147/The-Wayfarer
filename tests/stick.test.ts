import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Input } from '../src/core/input.ts'
import { Stick, STICK } from '../src/core/stick.ts'
import type { Viewport } from '../src/core/viewport.ts'

const R = STICK.radius
/** 按在 (200, 200)，再推到離圓心 [x, y] 的地方。 */
const push = (x: number, y: number) => { const s = new Stick(); s.press(1, { x: 200, y: 200 }); s.move(1, { x: 200 + x, y: 200 + y }); return s }

describe('搖桿', () => {
  it('按下去就出現在那裡，還沒推不會走', () => {
    const s = push(0, 0)
    expect(s.base).toEqual({ x: 200, y: 200 })
    expect(s.dir).toBeNull()
  })

  it('推一點點不算動，推過去才走', () => {
    expect(push(R * STICK.dead - 1, 0).dir).toBeNull()
    expect(push(R * STICK.dead + 1, 0).dir).toEqual({ x: 1, z: 0 })
  })

  it('輕推走，推到底跑；鬆一點還在跑，再鬆才變回走', () => {
    const s = push(R * 0.6, 0)
    expect(s.running).toBe(false)
    s.move(1, { x: 200 + R, y: 200 })
    expect(s.running).toBe(true)
    s.move(1, { x: 200 + R * 0.82, y: 200 })
    expect(s.running).toBe(true)
    s.move(1, { x: 200 + R * 0.6, y: 200 })
    expect(s.running).toBe(false)
    expect(s.dir).not.toBeNull()
  })

  it('放開立刻停，什麼都不留', () => {
    const s = push(R * 2, R)
    s.release(1)
    expect([s.dir, s.running, s.base, s.knob]).toEqual([null, false, null, { x: 0, y: 0 }])
    // 放開之後才到的移動事件不算
    s.move(1, { x: 400, y: 200 })
    expect(s.dir).toBeNull()
  })

  it('只聽按下去的那一隻手指', () => {
    const s = push(R, 0)
    s.press(2, { x: 50, y: 50 })
    s.move(2, { x: 50, y: 300 })
    s.release(2)
    expect(s.dir).toEqual({ x: 1, z: 0 })
    s.release()
    expect(s.dir).toBeNull()
  })

  it('方向接近正的就當作正的，斜的照推的方向，長度都是 1', () => {
    expect(push(R, R * 0.15).dir).toEqual({ x: 1, z: 0 })
    expect(push(-R * 0.1, -R).dir).toEqual({ x: 0, z: -1 })
    const { x, z } = push(R * 0.7, -R * 0.5).dir!
    expect(z / x).toBeCloseTo(-5 / 7)
    expect(Math.hypot(x, z)).toBeCloseTo(1)
  })

  it('拖太遠圓心會跟上，往回推馬上轉向；圓鈕不超出圓圈', () => {
    const s = push(R * 5, 0)
    expect(s.base!.x).toBeCloseTo(200 + R * (5 - STICK.leash))
    expect(s.knob.x).toBeCloseTo(R)
    s.move(1, { x: s.base!.x - R * 0.5, y: 200 })
    expect(s.dir).toEqual({ x: -1, z: 0 })
  })
})

describe('手機的手指', () => {
  let win: EventTarget
  let canvas: EventTarget
  beforeEach(() => {
    win = new EventTarget()
    canvas = new EventTarget()
    vi.stubGlobal('window', win)
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    vi.stubGlobal('HTMLButtonElement', class {})
    vi.stubGlobal('HTMLTextAreaElement', class {})
  })
  afterEach(() => { vi.unstubAllGlobals() })

  const open = (phone = true) => {
    const viewport = { phone, width: 800, inside: (e: PointerEvent) => ({ x: e.clientX, y: e.clientY }) } as unknown as Viewport
    const input = new Input(viewport)
    input.watch(canvas as HTMLElement)
    return { input, viewport }
  }
  const finger = (type: string, pointerId: number, clientX = 0, clientY = 0, target = win) => target.dispatchEvent(Object.assign(new Event(type), { pointerId, clientX, clientY, pointerType: 'touch' }))
  const down = (id: number, x: number, y: number) => finger('pointerdown', id, x, y, canvas)

  it('左半邊是搖桿，右半邊不是', () => {
    const { input } = open()
    down(1, 600, 200)
    finger('pointermove', 1, 700, 200)
    expect(input.direction()).toBeNull()
    down(2, 100, 200)
    finger('pointermove', 2, 100, 300)
    expect(input.direction()).toEqual({ x: 0, z: 1 })
    expect(input.running).toBe(true)
  })

  it('放開搖桿的那一刻就沒有方向，另一隻手指還按著也一樣', () => {
    const { input } = open()
    down(1, 100, 200)
    finger('pointermove', 1, 160, 200)
    down(2, 700, 200)
    finger('pointerup', 1)
    expect([input.direction(), input.running]).toEqual([null, false])
    expect(input.pointer).toEqual({ x: 700, y: 200 })
  })

  it('另一隻手指放開，搖桿照走', () => {
    const { input } = open()
    down(1, 100, 200)
    finger('pointermove', 1, 160, 200)
    down(2, 700, 200)
    finger('pointerup', 2)
    expect(input.direction()).toEqual({ x: 1, z: 0 })
  })

  it.each([
    ['來電打斷', () => finger('pointercancel', 1)],
    ['視窗失去焦點', () => win.dispatchEvent(new Event('blur'))],
  ])('%s：停下來，也不算點一下', (_, interrupt) => {
    const { input } = open()
    down(1, 100, 200)
    interrupt()
    expect([input.direction(), input.pointer, input.strayed]).toEqual([null, null, true])
  })

  it('轉動手機時全部放開', () => {
    const { input, viewport } = open()
    down(1, 100, 200)
    finger('pointermove', 1, 160, 200)
    viewport.onTurn()
    expect(input.direction()).toBeNull()
    // 手指還沒離開，轉完的移動事件不能讓他又走起來
    finger('pointermove', 1, 300, 300)
    expect(input.direction()).toBeNull()
  })

  it('平板與電腦沒有搖桿', () => {
    const { input } = open(false)
    down(1, 100, 200)
    finger('pointermove', 1, 200, 200)
    expect([input.stick, input.direction(), input.pointer]).toEqual([null, null, { x: 200, y: 200 }])
  })
})

it('換手指推：前一隻放開，還按著的那隻接著推得動', () => {
  const stick = new Stick()
  stick.press(1, { x: 100, y: 200 })
  stick.press(2, { x: 120, y: 200 })
  stick.move(2, { x: 130, y: 200 })
  expect(stick.dir).toBeNull()
  stick.release(1)
  expect(stick.dir).toBeNull()
  stick.move(2, { x: 170, y: 200 })
  expect(stick.dir).toEqual({ x: 1, z: 0 })
  stick.release(2)
  expect(stick.base).toBeNull()
})

it('等著的手指先放開，或全部作廢，就不會自己接手', () => {
  const stick = new Stick()
  stick.press(1, { x: 100, y: 200 })
  stick.press(2, { x: 120, y: 200 })
  stick.release(2)
  stick.release(1)
  expect(stick.base).toBeNull()
  stick.press(1, { x: 100, y: 200 })
  stick.press(2, { x: 120, y: 200 })
  stick.release()
  expect(stick.base).toBeNull()
})

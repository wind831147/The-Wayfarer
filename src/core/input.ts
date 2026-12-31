import { Stick } from './stick.ts'
import type { Point, Viewport } from './viewport.ts'

const KEYS: Record<string, [number, number]> = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
}
/** 手指離按下去的地方這麼遠以內，還算是點一下。 */
const STRAY = 12

export class Input {
  private held = new Set<string>()
  private listeners = new Map<string, (e: KeyboardEvent) => void>()
  private readonly viewport: Viewport
  /** 手機左半邊的搖桿；平板與電腦是 null。 */
  readonly stick: Stick | null
  /** 滑鼠或手指正按在畫面的哪裡；沒按是 null。好幾隻手指時是最後按下的那一隻。要先呼叫 watch()。 */
  pointer: Point | null = null
  /** 按下去以後拖開了，放開時不算點一下。 */
  strayed = false
  /** 最近一次是用手指操作的；提示要寫手機的操作。 */
  touch = matchMedia('(pointer: coarse)').matches
  private finger: number | null = null
  private from: Point = { x: 0, y: 0 }

  constructor(viewport: Viewport) {
    this.viewport = viewport
    this.stick = viewport.phone ? new Stick() : null
    viewport.onTurn = () => this.release()
    window.addEventListener('keydown', (e) => {
      // 正在輸入框裡打字或貼上
      if (e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLTextAreaElement) return
      this.touch = false
      // 焦點在按鈕上時，空白鍵與 Enter 留給按鈕
      if ((e.code === 'Space' || e.code === 'Enter') && e.target instanceof HTMLButtonElement) return
      if (KEYS[e.code]) e.preventDefault()
      this.held.add(e.code)
      if (!e.repeat) this.listeners.get(e.code)?.(e)
    })
    window.addEventListener('pointerdown', (e) => { this.touch = e.pointerType === 'touch' }, true)
    window.addEventListener('keyup', (e) => this.held.delete(e.code))
    // 切換視窗時不會收到 keyup，必須清空以免角色自己一直走
    window.addEventListener('blur', () => this.release())
  }

  /** 全部當作已經放開：切走、轉動手機、被來電打斷時，後面不一定收得到放開的事件。 */
  release(): void {
    this.held.clear()
    this.pointer = this.finger = null
    this.strayed = true
    this.stick?.release()
  }

  /** 在這個元素上按下去才算；按著拖出去也還算。 */
  watch(target: HTMLElement): void {
    const { viewport, stick } = this
    target.addEventListener('pointerdown', (e) => {
      const at = viewport.inside(e)
      this.finger = e.pointerId
      this.pointer = this.from = at
      this.strayed = false
      if (e.pointerType === 'touch' && at.x < viewport.width / 2) stick?.press(e.pointerId, at)
    })
    window.addEventListener('pointermove', (e) => {
      const at = viewport.inside(e)
      stick?.move(e.pointerId, at)
      if (e.pointerId !== this.finger) return
      this.pointer = at
      if (Math.hypot(at.x - this.from.x, at.y - this.from.y) > STRAY) this.strayed = true
    })
    for (const end of ['pointerup', 'pointercancel'] as const) {
      window.addEventListener(end, (e) => {
        stick?.release(e.pointerId)
        if (e.pointerId !== this.finger) return
        this.pointer = this.finger = null
        // 被系統搶走的不是點一下
        if (end === 'pointercancel') this.strayed = true
      })
    }
  }

  /** 這些鍵有沒有哪一個正按著。 */
  holding(...codes: string[]): boolean {
    return codes.some((code) => this.held.has(code))
  }

  onPress(code: string, fn: (e: KeyboardEvent) => void): void {
    this.listeners.set(code, fn)
  }

  get running(): boolean {
    return this.holding('ShiftLeft', 'ShiftRight') || !!this.stick?.running
  }

  /** 正規化後的移動方向，沒有輸入時為 null。 */
  direction(): { x: number; z: number } | null {
    if (this.stick?.dir) return this.stick.dir
    let x = 0
    let z = 0
    for (const code of this.held) {
      const k = KEYS[code]
      if (k) { x += k[0]; z += k[1] }
    }
    x = Math.sign(x)
    z = Math.sign(z)
    if (!x && !z) return null
    const len = Math.hypot(x, z)
    return { x: x / len, z: z / len }
  }
}

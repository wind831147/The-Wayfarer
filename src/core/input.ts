import type { Point, Viewport } from './viewport.ts'

const KEYS: Record<string, [number, number]> = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
}

export class Input {
  private held = new Set<string>()
  private listeners = new Map<string, (e: KeyboardEvent) => void>()
  /** 滑鼠或手指正按在畫面的哪裡；沒按是 null。要先呼叫 watch()。 */
  pointer: Point | null = null
  /** 最近一次是用手指操作的；提示要寫手機的操作。 */
  touch = matchMedia('(pointer: coarse)').matches

  constructor() {
    window.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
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
    window.addEventListener('blur', () => { this.held.clear(); this.release() })
  }

  /** 手指當作已經放開。 */
  release(): void {
    this.pointer = null
  }

  /** 在這個元素上按下去才算；按著拖出去也還算。 */
  watch(target: HTMLElement, viewport: Viewport): void {
    const at = (e: PointerEvent) => viewport.inside(e)
    target.addEventListener('pointerdown', (e) => { this.pointer = at(e) })
    window.addEventListener('pointermove', (e) => { if (this.pointer) this.pointer = at(e) })
    for (const end of ['pointerup', 'pointercancel'] as const) window.addEventListener(end, () => { this.pointer = null })
  }

  /** 這些鍵有沒有哪一個正按著。 */
  holding(...codes: string[]): boolean {
    return codes.some((code) => this.held.has(code))
  }

  onPress(code: string, fn: (e: KeyboardEvent) => void): void {
    this.listeners.set(code, fn)
  }

  get running(): boolean {
    return this.holding('ShiftLeft', 'ShiftRight')
  }

  /** 正規化後的移動方向，沒有輸入時為 null。 */
  direction(): { x: number; z: number } | null {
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

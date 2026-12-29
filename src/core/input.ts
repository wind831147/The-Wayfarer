const KEYS: Record<string, [number, number]> = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
}

export class Input {
  private held = new Set<string>()
  private listeners = new Map<string, (e: KeyboardEvent) => void>()

  constructor() {
    window.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      // 焦點在按鈕上時，空白鍵與 Enter 留給按鈕
      if ((e.code === 'Space' || e.code === 'Enter') && e.target instanceof HTMLButtonElement) return
      if (KEYS[e.code]) e.preventDefault()
      this.held.add(e.code)
      if (!e.repeat) this.listeners.get(e.code)?.(e)
    })
    window.addEventListener('keyup', (e) => this.held.delete(e.code))
    // 切換視窗時不會收到 keyup，必須清空以免角色自己一直走
    window.addEventListener('blur', () => this.held.clear())
  }

  onPress(code: string, fn: (e: KeyboardEvent) => void): void {
    this.listeners.set(code, fn)
  }

  get running(): boolean {
    return this.held.has('ShiftLeft') || this.held.has('ShiftRight')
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

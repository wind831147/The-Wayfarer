import type { EndingScreen } from '../../ui/index.ts'
import type { Mode } from './mode.ts'

/** 最後一關做完的全黑畫面，按任意鍵離開。 */
export class EndingMode implements Mode {
  readonly allows = [] as const
  private readonly screen: EndingScreen

  constructor(screen: EndingScreen, leave: () => void) {
    this.screen = screen
    screen.onLeave = leave
  }

  show(text: string): void {
    this.screen.show(text)
  }

  update(): void {}

  exit(): void {
    this.screen.hide()
  }

  // 沒有寫的話 Esc 會去開系統選單
  cancel(): void {}
}

import type { LoadResult } from '../../save/index.ts'
import type { TitleScreen } from '../../ui/index.ts'
import type { Mode } from './mode.ts'

/** 標題畫面。背後的世界照常繪製，但不接受操作；按鈕由 TitleScreen 自己處理。 */
export class TitleMode implements Mode {
  readonly allows = []
  private readonly screen: TitleScreen

  constructor(screen: TitleScreen) {
    this.screen = screen
  }

  show(save: LoadResult): void {
    this.screen.show(save)
  }

  update(): void {}

  exit(): void {
    this.screen.hide()
  }
}

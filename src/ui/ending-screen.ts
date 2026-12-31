/** 字還沒浮出來之前不收按鍵，免得玩家手還按著就跳過了。 */
const HOLD = 1500

/** 全黑，一行白字，按任意鍵離開。 */
export class EndingScreen {
  onLeave: () => void = () => {}
  private readonly root = document.getElementById('ending')!
  private since = 0

  constructor() {
    this.root.addEventListener('click', () => this.leave())
    window.addEventListener('keydown', (e) => { if (!e.repeat) this.leave() })
  }

  show(text: string): void {
    document.getElementById('ending-text')!.textContent = text
    this.since = performance.now()
    this.root.hidden = false
  }

  hide(): void {
    this.root.hidden = true
  }

  private leave(): void {
    if (!this.root.hidden && performance.now() - this.since > HOLD) this.onLeave()
  }
}

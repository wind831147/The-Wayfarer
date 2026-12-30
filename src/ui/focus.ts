/** 讓方向鍵在一組按鈕間移動焦點；Tab、Enter、空白鍵沿用瀏覽器行為。 */
export function arrowFocus(root: HTMLElement, selector: string): void {
  root.addEventListener('keydown', (e) => {
    const step = ['ArrowDown', 'KeyS'].includes(e.code) ? 1 : ['ArrowUp', 'KeyW'].includes(e.code) ? -1 : 0
    if (!step) return
    e.preventDefault()
    const list = [...root.querySelectorAll<HTMLElement>(selector)].filter((b) => b.offsetParent !== null)
    if (!list.length) return
    const at = list.indexOf(document.activeElement as HTMLElement)
    list[at < 0 ? 0 : (at + step + list.length) % list.length].focus()
  })
}

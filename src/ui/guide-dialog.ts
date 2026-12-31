const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

export type Guide = 'iphone' | 'menu' | 'line' | 'meta'

/** 教玩家怎麼加到主畫面，或怎麼從 LINE、Facebook 換到真正的瀏覽器。步驟寫在 index.html，這裡只選要看哪一種。 */
export class GuideDialog {
  onMove: (() => void) | null = null
  private readonly dialog = el<HTMLDialogElement>('guide')

  constructor() {
    el('guide-close').addEventListener('click', () => this.dialog.close())
    this.dialog.addEventListener('click', (e) => { if (e.target === this.dialog) this.dialog.close() })
    el('guide-move').addEventListener('click', () => {
      this.dialog.close()
      this.onMove?.()
    })
    el('guide-copy').addEventListener('click', () => void this.copy())
  }

  show(guide: Guide): void {
    const leaving = guide === 'line' || guide === 'meta'
    el('guide-title').textContent = leaving ? '換瀏覽器開啟' : '加到主畫面'
    for (const steps of this.dialog.querySelectorAll<HTMLElement>('[data-guide]')) steps.hidden = steps.dataset.guide !== guide
    // LINE 看到網址有這一項，會改用手機的瀏覽器打開
    const out = new URL(location.href)
    out.searchParams.set('openExternalBrowser', '1')
    el<HTMLAnchorElement>('guide-out').href = out.href
    el('guide-out').hidden = guide !== 'line'
    el('guide-copy').hidden = !leaving
    el('guide-copy').textContent = '複製網址'
    el('guide-move').hidden = guide === 'menu' || !this.onMove
    el('guide-note').hidden = guide === 'menu'
    el('guide-note').textContent = leaving ? '進度不會自己跟過去。想接著玩，先用「搬移進度」帶走。' : '主畫面那一份的進度是分開的。想接著玩，先用「搬移進度」帶過去。'
    this.dialog.showModal()
    el('guide-close').focus()
  }

  private async copy(): Promise<void> {
    const url = `${location.origin}${location.pathname}`
    try {
      await navigator.clipboard.writeText(url)
      el('guide-copy').textContent = '複製好了'
    } catch {
      el('guide-note').hidden = false
      el('guide-note').textContent = url
    }
  }
}

/** 叫 service worker 做一件事，回傳做到了沒有。 */
const ask = (worker: ServiceWorker, what: 'ready' | 'switch') => new Promise<boolean>((done) => {
  const { port1, port2 } = new MessageChannel()
  port1.onmessage = (e) => done(e.data === true)
  worker.postMessage(what, [port2])
})

/** 離線版：第一次打開就在背景下載全部檔案，之後沒有網路也能玩。沒有它遊戲照樣能玩，所以失敗一律安靜。 */
export class Offline {
  /** 全部下載好了，現在斷線也能玩。 */
  onReady: () => void = () => {}
  /** 現在可不可以重新載入：在標題畫面、還沒開始玩。 */
  private readonly idle: () => boolean
  private readonly workers: ServiceWorkerContainer | undefined = navigator.serviceWorker
  private registration: ServiceWorkerRegistration | null = null

  constructor(idle: () => boolean) {
    this.idle = idle
  }

  async start(): Promise<void> {
    const { workers } = this
    if (!workers) return
    try {
      if (new URLSearchParams(location.search).get('sw') === 'off') {
        await (await workers.getRegistration('./'))?.unregister()
        return
      }
      this.registration = await workers.register('./sw.js', { updateViaCache: 'none' })
      if (await this.renew()) return
      const { active } = await workers.ready
      if (active && await ask(active, 'ready')) this.onReady()
    } catch { /* 瀏覽器不給裝，或下載到一半斷線 */ }
  }

  /** 新版已經在背景下載好的話，換上並重新載入。只在剛打開與回到標題時呼叫，玩到一半絕不換。 */
  async renew(): Promise<boolean> {
    const { registration, workers } = this
    if (!registration || !workers) return false
    const { waiting } = registration
    // 還沒有新版就去問一聲；有的話在背景下載，下一次回到標題才換
    if (!waiting) { void registration.update().catch(() => {}); return false }
    // 先確定檔案齊全再看玩家開始玩了沒有，換的那一下才會很快
    if (!await ask(waiting, 'ready') || !this.idle()) return false
    // 換的這一下不收操作，才不會剛按「新的旅程」就重新載入；太久沒換成就當作沒這回事
    const held = document.activeElement
    document.body.inert = true
    const changed = new Promise((done) => { workers.addEventListener('controllerchange', done, { once: true }) })
    const late = new Promise<false>((done) => { setTimeout(() => done(false), 4000) })
    if (await Promise.race([ask(waiting, 'switch').then((ok) => ok && changed), late])) {
      location.reload()
      return true
    }
    document.body.inert = false
    if (held instanceof HTMLElement) held.focus()
    return false
  }
}

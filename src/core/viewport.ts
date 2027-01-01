/** 短邊不到這麼多點的觸控裝置是手機。平板最窄的是 744，摺疊機攤開在 600 以上。 */
const PHONE = 600
/** 電腦的視窗比這矮，選單改排兩欄才不用捲；太窄就排不下兩欄。 */
const SHORT = { height: 790, width: 620 }

export interface Point { x: number; y: number }

/** 只看有沒有觸控與短邊，不看瀏覽器報的名字：名字會騙人，也認不出新的手機。 */
export const isPhone = (touch: boolean, width: number, height: number): boolean => touch && Math.min(width, height) < PHONE

/** 手機直著拿，畫面就順時針轉 90 度，永遠是橫的。 */
export const isTurned = (phone: boolean, width: number, height: number): boolean => phone && height > width

/** 實體畫面上的一點，換成容器裡的位置。width 是實體畫面的寬。 */
export const toInside = ({ x, y }: Point, turned: boolean, width: number): Point => (turned ? { x: y, y: width - x } : { x, y })

/**
 * 整個遊戲的容器：現在是不是手機、有沒有轉過來、手指按在容器的哪裡，都問這裡。
 * 元素的 clientWidth、offsetTop 不受旋轉影響，可以直接用；事件的 clientX、clientY 是實體畫面的，一定要經過 inside()。
 */
export class Viewport {
  readonly phone: boolean
  turned = false
  /** 剛轉過來或轉回去，手指的位置全部作廢；由 Input 接。 */
  onTurn: () => void = () => {}
  private readonly outer: HTMLElement

  constructor(outer: HTMLElement) {
    this.outer = outer
    // 用整台裝置的大小：平板分割畫面、電腦縮窄視窗都不算手機
    this.phone = isPhone(navigator.maxTouchPoints > 0 || matchMedia('(any-pointer: coarse)').matches, screen.width, screen.height)
    document.body.classList.toggle('phone', this.phone)
    new ResizeObserver(() => this.measure()).observe(outer)
    this.measure()
    if (this.phone) this.quiet()
    visualViewport?.addEventListener('resize', () => this.unzoom())
  }

  /** 手指只用來玩：不捲動、不下拉重新整理、不放大，長按不跳選單。要捲的加 class scroll，輸入框照常。 */
  private quiet(): void {
    const pinching = (e: Event) => e.type.startsWith('gesture') || ('touches' in e && (e as TouchEvent).touches.length > 1 && !!(e.target as Element).closest?.('textarea'))
    const free = (e: Event) => e.target instanceof Element && !!e.target.closest('.scroll, textarea')
    const stop = (e: Event) => { if (e.cancelable && !this.zoomed && (pinching(e) || !free(e))) e.preventDefault() }
    document.addEventListener('touchmove', stop, { passive: false })
    document.addEventListener('contextmenu', stop)
    // iPhone 兩指縮放
    for (const kind of ['gesturestart', 'gesturechange']) document.addEventListener(kind, stop)
  }

  private get zoomed(): boolean {
    return (visualViewport?.scale ?? 1) > 1.01
  }

  /** 還是被放大了（輔助使用、瀏覽器自己放大）就彈回原尺寸；手勢平常被我們擋著，玩家自己縮不回來。 */
  private unzoom(): void {
    const { zoomed } = this
    document.body.classList.toggle('zoomed', zoomed)
    if (!zoomed) return
    // 改寫這一行，瀏覽器才會重新套用；內容一樣的話它不理
    const meta = document.querySelector<HTMLMetaElement>('meta[name=viewport]')!
    const { content } = meta
    meta.content = `${content}, minimum-scale=1`
    requestAnimationFrame(() => { meta.content = content; scrollTo(0, 0) })
  }

  /** 只切換 turned；寬高由樣式表照容器算，才不會慢一格而跳動。 */
  private measure(): void {
    const { clientWidth, clientHeight } = this.outer
    document.body.classList.toggle('short', !this.phone && clientHeight < SHORT.height && clientWidth >= SHORT.width)
    const turned = isTurned(this.phone, clientWidth, clientHeight)
    if (turned === this.turned) return
    this.turned = turned
    document.body.classList.toggle('turned', turned)
    this.onTurn()
  }

  /** 容器有多寬。 */
  get width(): number {
    return this.turned ? this.outer.clientHeight : this.outer.clientWidth
  }

  inside(e: { clientX: number; clientY: number }): Point {
    return toInside({ x: e.clientX, y: e.clientY }, this.turned, this.outer.clientWidth)
  }
}

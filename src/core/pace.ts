/** 量多久算一段；連續兩段都太慢才算真的跑不動，一時頓一下不算。 */
const SPAN = 3
const SPANS = 2
/** 一秒少於幾格算太慢。省電模式固定 30 格，不能算慢。 */
const SLOW = 27
/** 剛換場面、剛調完畫質的頭幾秒本來就會頓。 */
const SETTLE = 1

/** 量畫面跑不跑得動。只負責說「該降一級了」，怎麼降是別人的事。 */
export class Pace {
  private time = -SETTLE
  private frames = 0
  private slow = 0
  private off = false

  /** 每畫一格呼叫一次。dt 是這一格花了幾秒；steady 是正常在玩，黑幕與暫停時不算。回傳真代表該降一級。 */
  tick(dt: number, steady: boolean): boolean {
    if (this.off) return false
    if (!steady) { this.restart(); return false }
    this.time += dt
    if (this.time <= 0) return false
    this.frames++
    if (this.time < SPAN) return false
    this.slow = this.frames / this.time < SLOW ? this.slow + 1 : 0
    this.time = this.frames = 0
    if (this.slow < SPANS) return false
    this.restart()
    return true
  }

  /** 從頭量起。 */
  restart(): void {
    this.time = -SETTLE
    this.frames = this.slow = 0
  }

  /** 玩家自己選了畫質，這一次就不再替他改。 */
  stop(): void {
    this.off = true
  }
}

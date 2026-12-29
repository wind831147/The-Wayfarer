import type { StoryBeat } from '../content/types.ts'

/** 各文字速度每秒顯示的字數。 */
export const TEXT_SPEED = { normal: 32, fast: 70, instant: 1e6 }
/** 自動行走時，每句打完字後停留的秒數。 */
const AUTO_HOLD = 1.4

/** 一段對話的播放狀態：逐字顯示、跳過、換句（不含畫面）。 */
export class Dialogue {
  readonly beat: StoryBeat
  index = 0
  done = false
  private shown = 0
  private held = 0

  constructor(beat: StoryBeat) {
    this.beat = beat
    this.done = beat.lines.length === 0
  }

  get line(): StoryBeat['lines'][number] {
    return this.beat.lines[Math.min(this.index, this.beat.lines.length - 1)]
  }

  get visible(): string {
    return this.line.text.slice(0, Math.floor(this.shown))
  }

  get complete(): boolean {
    return this.shown >= this.line.text.length
  }

  /** 字還沒打完就先顯示整句，否則前往下一句。 */
  advance(): void {
    if (!this.complete) {
      this.shown = this.line.text.length
      return
    }
    if (this.index + 1 >= this.beat.lines.length) {
      this.done = true
      return
    }
    this.index++
    this.shown = 0
    this.held = 0
  }

  update(dt: number, auto: boolean, speed = TEXT_SPEED.normal): void {
    if (this.done) return
    if (!this.complete) {
      this.shown = Math.min(this.line.text.length, this.shown + dt * speed)
      return
    }
    this.held += dt
    if (auto && this.held >= AUTO_HOLD) this.advance()
  }
}

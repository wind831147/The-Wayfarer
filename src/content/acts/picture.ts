import type { PictureDef } from './types.ts'

/** 看一張全螢幕的圖：停在哪一格、看過哪些、能不能關。 */
export class Picture {
  readonly def: PictureDef
  at = 0
  readonly seen = new Set<number>([0])
  done = false
  /** 自己移去落款，念完就關。 */
  private leaving = false
  private held = 0

  constructor(def: PictureDef) {
    this.def = def
  }

  get text(): string {
    return this.def.panels[this.at].text
  }

  private get last(): number {
    return this.def.panels.length - 1
  }

  get canClose(): boolean {
    return this.def.must.every((i) => this.seen.has(i))
  }

  look(i: number): void {
    if (this.leaving || i < 0 || i > this.last) return
    this.at = i
    this.seen.add(i)
  }

  move(step: number): void {
    this.look(this.at + step)
  }

  /** 想關掉。還有該看的沒看，或還沒念落款，都不會馬上關。 */
  close(): void {
    if (this.leaving) { if (this.held > 0.25) this.done = true; return }
    if (!this.canClose) return
    if (this.seen.has(this.last)) { this.done = true; return }
    this.look(this.last)
    this.leaving = true
  }

  update(dt: number): void {
    if (!this.leaving) return
    this.held += dt
    if (this.held > LINGER) this.done = true
  }
}

/** 自己移去落款之後，停多久才關。 */
const LINGER = 1.8

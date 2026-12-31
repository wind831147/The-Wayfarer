import { Picture, type PictureDef } from '../../content/acts/index.ts'
import type { PictureView } from '../../ui/index.ts'
import type { Mode } from './mode.ts'

/** 全螢幕看一張圖，看完做指定的事。 */
export class PictureMode implements Mode {
  readonly allows = [] as const
  private readonly view: PictureView
  private picture!: Picture
  private done!: () => void

  constructor(view: PictureView) {
    this.view = view
    view.onLook = (i) => this.picture.look(i)
    view.onNext = () => this.interact()
    view.onClose = () => this.picture.close()
  }

  /** again 是從選單重看：隨時可以關。 */
  begin(def: PictureDef, done: () => void, again = false): void {
    this.picture = new Picture(def)
    if (again) def.panels.forEach((_, i) => this.picture.seen.add(i))
    this.done = done
  }

  update(dt: number): void {
    this.picture.update(dt)
    if (this.picture.done) this.done()
  }

  draw(): void {
    this.view.draw(this.picture)
  }

  exit(): void {
    this.view.draw(null)
  }

  /** 看下一格；看到最後就收起來。 */
  interact(): void {
    const { picture } = this
    if (picture.at === picture.def.panels.length - 1) picture.close()
    else picture.move(1)
  }

  /** 三格一排，上下是換排。 */
  moveCursor(step: number, vertical = false): void {
    const { at, def } = this.picture
    const to = at + step * (vertical && !def.panels[at].sheet ? 3 : 1)
    if (to < def.panels.length) this.picture.look(to)
  }

  cancel(): void {
    this.picture.close()
  }
}

import type { Picture } from '../content/acts/index.ts'
import { inkFigure } from './ink-figures.ts'

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

/** 全螢幕的一張舊紙，一格一格看。 */
export class PictureView {
  onLook: (i: number) => void = () => {}
  onNext: () => void = () => {}
  onClose: () => void = () => {}
  private shown: Picture | null = null
  private cells: HTMLButtonElement[] = []

  constructor() {
    el('picture-next').addEventListener('click', () => this.onNext())
    el('picture-close').addEventListener('click', () => this.onClose())
  }

  draw(p: Picture | null): void {
    el('picture').hidden = !p
    if (!p) { this.shown = null; return }
    if (p !== this.shown) this.build(p)
    this.cells.forEach((b, i) => {
      b.classList.toggle('at', i === p.at)
      b.classList.toggle('seen', p.seen.has(i))
    })
    if (el('picture-text').textContent !== p.text) el('picture-text').textContent = p.text
    el('picture-close').hidden = !p.canClose
  }

  private build(p: Picture): void {
    this.shown = p
    this.cells = p.def.panels.map(({ name }, i) => {
      const b = document.createElement('button')
      b.tabIndex = -1
      b.setAttribute('aria-label', name)
      b.innerHTML = inkFigure(i)
      if (i === p.def.panels.length - 1) b.className = 'signature'
      b.addEventListener('click', () => this.onLook(i))
      return b
    })
    el('picture-sheet').replaceChildren(...this.cells)
  }
}

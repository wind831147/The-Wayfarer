import type { Picture, Sheet } from '../content/acts/index.ts'
import { asset } from './asset.ts'

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

/** 全螢幕的一張舊紙，一格一格看。 */
export class PictureView {
  onLook: (i: number) => void = () => {}
  onNext: () => void = () => {}
  onClose: () => void = () => {}
  private shown: Picture | null = null
  private cells: HTMLButtonElement[] = []
  private paper: Sheet | null = null
  /** 先載好的圖要留著，不然瀏覽器可能又丟掉。 */
  private readonly ready = new Map<string, HTMLImageElement>()

  constructor() {
    el('picture-next').addEventListener('click', () => this.onNext())
    el('picture-close').addEventListener('click', () => this.onClose())
  }

  /** 先載好這一關要攤開的圖。 */
  prepare(names: string[]): void {
    for (const name of names) if (!this.ready.has(name)) this.ready.set(name, Object.assign(new Image(), { src: asset(name) }))
  }

  draw(p: Picture | null): void {
    el('picture').hidden = !p
    if (!p) { this.shown = null; return }
    if (p !== this.shown) this.build(p)
    const { sheet } = p.def.panels[p.at]
    if (sheet && sheet !== this.paper) this.lay(sheet)
    this.cells.forEach((b, i) => {
      b.classList.toggle('at', i === p.at)
      b.classList.toggle('seen', p.seen.has(i))
    })
    if (el('picture-text').textContent !== p.text) el('picture-text').textContent = p.text
    el('picture-close').hidden = !p.canClose
    // 只有一格就沒有下一格
    el('picture-next').hidden = p.def.panels.length === 1 || (!!sheet && p.at === p.def.panels.length - 1)
    const next = p.def.panels[p.at].next ?? '下一格'
    if (el('picture-next-label').textContent !== next) el('picture-next-label').textContent = next
  }

  private build(p: Picture): void {
    this.shown = p
    this.paper = null
    const place = el('picture-sheet')
    place.style.setProperty('--ratio', '1')
    place.style.backgroundSize = place.style.backgroundPosition = ''
    if (p.def.panels[0].sheet) { this.cells = []; return }
    this.cells = p.def.panels.map(({ name, area }, i) => {
      const [x, y, w, h] = area!
      const b = document.createElement('button')
      b.tabIndex = -1
      b.setAttribute('aria-label', name)
      Object.assign(b.style, { left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` })
      b.addEventListener('click', () => this.onLook(i))
      return b
    })
    el('picture-sheet').style.backgroundImage = `url(${asset(`paper/${p.def.image}`)})`
    el('picture-sheet').replaceChildren(...this.cells)
  }

  /** 攤開一張紙，把字寫上去。位置都用比例，紙放大縮小時字跟著走。 */
  private lay(sheet: Sheet): void {
    const { image, size: [w, h], frame: [i, n] = [0, 1], ink = [], match } = sheet
    this.paper = sheet
    const place = el('picture-sheet')
    place.style.setProperty('--ratio', String(w / h))
    place.style.backgroundImage = `url(${asset(`paper/${image}`)})`
    place.style.backgroundSize = `${n * 100}% 100%`
    place.style.backgroundPosition = `${n > 1 ? (i / (n - 1)) * 100 : 50}% 0`
    const at = (node: HTMLElement, [x, y, bw, bh]: readonly number[]) => Object.assign(node.style, { left: `${(x / w) * 100}%`, top: `${(y / h) * 100}%`, width: `${(bw / w) * 100}%`, height: `${(bh / h) * 100}%` })
    const words = ink.map(({ text, rect, size, line }) => {
      const p = document.createElement('p')
      p.textContent = text
      at(p, rect)
      p.style.fontSize = `${(size / w) * 100}cqw`
      p.style.lineHeight = String(line)
      return p
    })
    const scrap = match && document.createElement('i')
    if (scrap) {
      const [x, y, sw, sh] = match.from
      at(scrap, match.at)
      scrap.style.backgroundImage = `url(${asset(`paper/${match.image}`)})`
      scrap.style.backgroundSize = `${100 / sw}% ${100 / sh}%`
      scrap.style.backgroundPosition = `${(x / (1 - sw) || 0) * 100}% ${(y / (1 - sh) || 0) * 100}%`
    }
    place.replaceChildren(...words, ...(scrap ? [scrap] : []))
  }
}

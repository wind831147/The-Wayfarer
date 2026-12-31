export interface Spot { x: number; y: number }
const SVG = 'http://www.w3.org/2000/svg'
/** 一筆掃過去的墨痕：起筆重、收筆乾，中間有飛白。 */
const STROKE = 'M4 58 C60 22 150 6 296 14 C230 20 170 30 128 44 C176 34 220 30 268 34 C190 42 96 58 30 74 C16 76 2 70 4 58 Z'
/** 招名墊的那一片：兩頭是乾筆的毛邊。 */
const PLATE = 'M12 14 C40 6 120 5 200 6 C240 6 270 5 296 9 L262 14 L298 21 L250 25 L292 35 L258 41 L298 50 L254 55 L284 64 L240 68 C190 74 90 76 30 71 C10 68 3 58 5 42 C3 28 4 18 12 14 Z'
const LEAF = 'M0 0 C10 -7 26 -7 40 0 C26 5 10 5 0 0 Z'

/** 招式的水墨演出，全部疊在 3D 畫面上，只動位移與透明度，手機不會多耗電。 */
export class InkView {
  private readonly layer = document.getElementById('ink')!

  /** 出招前：四周暗下來，寫出招名。 */
  name(text: string): void {
    this.add('ink-shade')
    const p = this.add('ink-name')
    p.append(this.shape(PLATE, '0 0 300 80'))
    for (const word of text) {
      const b = document.createElement('b')
      b.textContent = word
      p.append(b)
    }
  }

  /** 打中的那一下：一道墨痕，墨點與竹葉散開。 */
  slash({ x, y }: Spot, from: 'left' | 'right', big: boolean): void {
    const box = this.add(`ink-slash ${from}${big ? ' big' : ''}`)
    box.style.left = `${x}px`
    box.style.top = `${y}px`
    box.append(this.shape(STROKE, '0 0 300 80'))
    const count = big ? 14 : 5
    for (let i = 0; i < count; i++) {
      const leaf = big && i % 3 === 0
      const bit = leaf ? this.shape(LEAF, '0 -8 40 16') : document.createElement('i')
      bit.classList.add(leaf ? 'leaf' : 'drop')
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.6
      const far = (big ? 80 : 40) * (0.6 + Math.random() * 0.9)
      bit.style.setProperty('--dx', `${Math.round(Math.cos(angle) * far)}px`)
      bit.style.setProperty('--dy', `${Math.round(Math.sin(angle) * far * 0.7)}px`)
      bit.style.setProperty('--turn', `${Math.round(Math.random() * 300)}deg`)
      bit.style.setProperty('--size', `${Math.round(5 + Math.random() * (big ? 11 : 5))}px`)
      box.append(bit)
    }
  }

  /** 吸一口氣：墨圈往身上收。 */
  gather({ x, y }: Spot): void {
    const box = this.add('ink-gather')
    box.style.left = `${x}px`
    box.style.top = `${y}px`
    box.append(document.createElement('i'), document.createElement('i'), document.createElement('i'))
  }

  clear(): void {
    this.layer.replaceChildren()
  }

  /** 每一件都有自己的 CSS 動畫，播完就拿掉。 */
  private add(kind: string): HTMLElement {
    const node = document.createElement('div')
    node.className = kind
    node.addEventListener('animationend', (e) => { if (e.target === node) node.remove() })
    this.layer.append(node)
    return node
  }

  private shape(d: string, box: string): SVGSVGElement {
    const svg = document.createElementNS(SVG, 'svg')
    svg.setAttribute('viewBox', box)
    svg.setAttribute('preserveAspectRatio', 'none')
    const path = document.createElementNS(SVG, 'path')
    path.setAttribute('d', d)
    svg.append(path)
    return svg
  }
}

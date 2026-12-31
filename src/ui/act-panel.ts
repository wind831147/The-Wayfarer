import type { BattleScene } from '../battle/index.ts'
import { CHARACTERS } from '../characters/index.ts'
import type { ActRun, DrillPanel } from '../content/acts/index.ts'
import { COMMAND_FIGURE, inkFigure } from './ink-figures.ts'

type Choice = 'attack' | 'defend'
/** 選過這麼多次，就不再寫怎麼操作。 */
const TAUGHT = 3
export interface Spot { x: number; y: number }

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
/** 內容沒變就不寫入，避免報讀器重複朗讀。 */
const write = (id: string, text: string) => { if (el(id).textContent !== text) el(id).textContent = text }

/** 照關卡走的時候疊在場景上的介面：目標、浮字、提示、按鍵、原地對練。 */
export class ActPanel {
  onPress: () => void = () => {}
  onChoice: (choice: Choice) => void = () => {}
  /** 滑鼠或手指正按著下方的按鍵。 */
  holding = false
  /** 用滑鼠的人沒有 Shift 可以按，改成點一下切換跑或走。 */
  running = false
  selected: Choice = 'attack'
  private readonly floats = new Map<object, HTMLElement>()
  private flash = 0
  /** 選過幾次了。頭幾次把怎麼選、怎麼出手寫出來。 */
  private tries = 0
  private asking = false

  constructor() {
    const deed = el('deed')
    deed.addEventListener('pointerdown', (e) => {
      e.preventDefault()
      this.holding = true
      this.onPress()
    })
    for (const end of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(end, () => { this.holding = false })
    el('run-toggle').addEventListener('click', (e) => {
      ;(e.currentTarget as HTMLElement).blur()
      this.running = !this.running
    })
    for (const choice of ['attack', 'defend'] as const) {
      const b = el(`bout-${choice}`)
      b.insertAdjacentHTML('afterbegin', inkFigure(COMMAND_FIGURE[choice]))
      b.addEventListener('click', () => {
        b.blur()
        this.selected = choice
        this.onChoice(choice)
      })
      b.addEventListener('pointerenter', () => { this.selected = choice })
    }
  }

  /** 大字面板的上緣在畫面第幾個像素。 */
  get boutTop(): number {
    return el('bout').offsetTop
  }

  /** 到底了就停住：連按同一個方向一定停在同一個，不用看著畫面選。 */
  moveChoice(step: number): void {
    this.selected = step < 0 ? 'attack' : 'defend'
  }

  /** above 是某個人頭頂在畫面上的位置。給 null 就全部收起來。 */
  draw(run: ActRun | null, above?: (who: string) => Spot): void {
    el('act').hidden = !run
    if (!run) {
      this.clearFloats()
      this.drawBout(null)
      return
    }
    write('goal', run.goal)
    el('dark').style.opacity = String(run.dark)
    this.drawFloats(run, above!)
    this.drawFoot(run)
    this.drawBout(run.drill)
  }

  private drawFloats(run: ActRun, above: (who: string) => Spot): void {
    for (const [line, node] of this.floats) if (!run.floats.includes(line as never)) { node.remove(); this.floats.delete(line) }
    const width = document.documentElement.clientWidth
    for (const f of run.floats) {
      let node = this.floats.get(f)
      if (!node) {
        node = document.createElement('p')
        node.className = f.big ? 'float big' : 'float'
        node.textContent = f.text
        el('floats').append(node)
        this.floats.set(f, node)
      }
      const at = above(f.who)
      // 說話的人在畫面外時，字留在畫面邊上
      const half = node.offsetWidth / 2 + 12
      const x = Math.min(width - half, Math.max(half, at.x))
      const y = Math.min(document.documentElement.clientHeight * 0.72, Math.max(node.offsetHeight + 74, at.y))
      node.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -100%)`
      node.classList.toggle('leaving', f.left < 0.25)
    }
  }

  private clearFloats(): void {
    for (const node of this.floats.values()) node.remove()
    this.floats.clear()
  }

  private drawFoot({ hint, prompt, meter, def }: ActRun): void {
    const lesson = el('lesson')
    lesson.hidden = !hint
    if (hint) {
      for (const [part, text] of [['.by-keys', hint.text], ['.by-touch', hint.touch ?? hint.text]] as const) {
        const span = lesson.querySelector(part)!
        if (span.textContent !== text) span.textContent = text
      }
      if (hint.flash !== this.flash) {
        lesson.classList.remove('again')
        void lesson.offsetWidth // 重新觸發動畫
        if (hint.flash) lesson.classList.add('again')
      }
      this.flash = hint.flash
    }
    el('meter').hidden = meter === null
    el('meter-fill').style.transform = `scaleX(${meter ?? 0})`
    el('deed').hidden = !prompt
    if (prompt) write('deed-label', prompt.label)
    el('deed-fill').style.transform = `scaleX(${prompt?.held ?? 0})`
    const runs = el('run-toggle')
    runs.hidden = !def.run
    runs.setAttribute('aria-pressed', String(this.running))
  }

  /** 比武：同一個大字面板，加上兩個人的體力。 */
  drawDuel(run: ActRun, scene: BattleScene, foe: string, above: (who: string) => Spot): void {
    el('act').hidden = false
    this.drawFloats(run, above)
    this.drawFoot(run)
    el('bout').hidden = false
    const { text, result } = scene.tell
    this.showBout(text, scene.awaiting, scene.guarding ? 'defend' : 'attack', result)
    el('run-toggle').hidden = true
    el('bout-vitals').hidden = false
    for (const [side, who, max] of [['hero', run.hero.who, scene.battle.hero.stats.hp], ['foe', foe, scene.battle.enemy.stats.hp]] as const) {
      write(`bout-${side}-name`, CHARACTERS[who].name)
      el(`bout-${side}-hp`).style.transform = `scaleX(${scene.shown[side === 'foe' ? 'enemy' : 'hero'] / max})`
    }
  }

  private drawBout(drill: DrillPanel | null): void {
    el('bout').hidden = !drill
    el('bout-vitals').hidden = true
    if (!drill) return
    this.showBout(drill.result ?? drill.tell, !drill.choice, drill.choice, !!drill.result)
  }

  /** 大字面板：動作描述或這一下的結果，加兩個指令。 */
  private showBout(text: string, awaiting: boolean, chosen: Choice | null, result: boolean): void {
    write('bout-text', text)
    el('bout-text').classList.toggle('result', result)
    if (this.asking && !awaiting) this.tries++
    this.asking = awaiting
    el('bout-how').hidden = this.tries >= TAUGHT
    for (const choice of ['attack', 'defend'] as const) {
      const b = el<HTMLButtonElement>(`bout-${choice}`)
      b.disabled = !awaiting
      b.classList.toggle('selected', awaiting ? choice === this.selected : choice === chosen)
    }
  }
}

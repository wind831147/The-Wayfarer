import { BALANCE, type BattleScene } from '../battle/index.ts'
import { CHARACTERS } from '../characters/index.ts'
import type { ActRun, DrillPanel } from '../content/acts/index.ts'
import type { Stick } from '../core/index.ts'

/** 會出現在大字面板上的指令，順序就是電腦上由左到右。 */
const CHOICES = ['attack', 'defend', 'disrupt', 'renew'] as const
export type Choice = (typeof CHOICES)[number]
/** 手機上由左到右：左手防禦、破勢，右手調息、攻擊。 */
const BY_THUMB: Choice[] = ['defend', 'disrupt', 'renew', 'attack']
/** 選過這麼多次，就不再寫怎麼操作。 */
const TAUGHT = 3
export interface Spot { x: number; y: number }
/** 畫面上直的一段，單位是 CSS 像素。 */
export interface Room { top: number; bottom: number }

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
/** 內容沒變就不寫入，避免報讀器重複朗讀。 */
const write = (id: string, text: string) => { if (el(id).textContent !== text) el(id).textContent = text }

/** 照關卡走的時候疊在場景上的介面：目標、浮字、提示、按鍵、原地對練。 */
export class ActPanel {
  onPress: () => void = () => {}
  onChoice: (choice: Choice) => void = () => {}
  onOption: (i: number) => void = () => {}
  /** 選項停在第幾個。 */
  option = 0
  private asked: ActRun['choosing'] = null
  private written = ''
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
  /** 按著按鍵的是哪一隻手指；另一隻在推搖桿，放開它不能算放開按鍵。 */
  private finger: number | null = null
  private readonly stick: Stick | null

  constructor(stick: Stick | null) {
    this.stick = stick
    const deed = el('deed')
    deed.addEventListener('pointerdown', (e) => {
      e.preventDefault()
      this.finger = e.pointerId
      this.holding = true
      this.onPress()
    })
    for (const end of ['pointerup', 'pointercancel'] as const) window.addEventListener(end, (e) => { if (e.pointerId === this.finger) this.release() })
    window.addEventListener('blur', () => this.release())
    el('run-toggle').addEventListener('click', (e) => {
      ;(e.currentTarget as HTMLElement).blur()
      this.running = !this.running
    })
    for (const choice of CHOICES) {
      const b = el(`bout-${choice}`)
      b.addEventListener('click', () => {
        b.blur()
        this.selected = choice
        this.onChoice(choice)
      })
      b.addEventListener('pointerenter', () => { this.selected = choice })
    }
  }

  /** 按鍵當作已經放開。 */
  release(): void {
    this.holding = false
    this.finger = null
  }

  /** 大字面板讓出來給人站的地方，從畫面第幾個像素到第幾個。電腦的面板在下面，手機的動作描述在上面、指令在兩個角落。 */
  get boutRoom(): Room {
    if (!this.stick) return { top: 0, bottom: el('bout').offsetTop }
    const tell = el('bout-tell')
    return { top: tell.offsetTop + tell.offsetHeight, bottom: el('bout-attack').offsetTop }
  }

  /** 到底了就停住：連按同一個方向一定停在同一個，不用看著畫面選。 */
  moveChoice(step: number): void {
    const row = (this.stick ? BY_THUMB : CHOICES).filter((c) => !el(`bout-${c}`).hidden)
    const at = row.indexOf(this.selected) + Math.sign(step)
    this.selected = row[Math.min(row.length - 1, Math.max(0, at))]
  }

  /** above 是某個人頭頂在畫面上的位置。給 null 就全部收起來。 */
  draw(run: ActRun | null, above?: (who: string) => Spot): void {
    el('act').hidden = !run
    if (!run) {
      this.clearFloats()
      this.drawChoosing(null)
      this.drawBout(null)
      return
    }
    write('goal', run.goal)
    this.drawNotes(run)
    this.drawChoosing(run.choosing)
    this.drawCard(run.card)
    this.drawBreath(run.breath)
    el('dark').style.opacity = String(run.dark)
    this.drawFloats(run, above!)
    this.drawFoot(run)
    this.drawStick(run.free)
    this.drawBout(run.drill)
  }

  private drawNotes({ notes, flags }: ActRun): void {
    const now = notes.map(({ flag, name, text }) => `${name}：${flags[flag] ? text : '　'}`).join('\n')
    if (now === this.written) return
    this.written = now
    el('notes').replaceChildren(...notes.map(({ flag, name, text }) => {
      const li = document.createElement('li')
      const b = document.createElement('b')
      b.textContent = name
      li.append(b, flags[flag] ? text : '')
      li.classList.toggle('known', !!flags[flag])
      return li
    }))
  }

  moveOption(step: number): void {
    const last = (this.asked?.options.length ?? 1) - 1
    this.option = Math.min(last, Math.max(0, this.option + Math.sign(step)))
  }

  private drawChoosing(choosing: ActRun['choosing']): void {
    el('choose').hidden = !choosing
    document.body.classList.toggle('choosing', !!choosing)
    if (choosing !== this.asked) {
      this.asked = choosing
      this.option = 0
      if (!choosing) return
      write('choose-ask', choosing.ask)
      el('choose-list').replaceChildren(...choosing.options.map(({ text, hint }, i) => {
        const b = document.createElement('button')
        b.tabIndex = -1
        b.textContent = text
        b.classList.toggle('hinted', hint)
        b.addEventListener('click', () => this.onOption(i))
        b.addEventListener('pointerenter', () => { this.option = i })
        return b
      }))
    }
    if (choosing) Array.from(el('choose-list').children).forEach((b, i) => b.classList.toggle('selected', i === this.option))
  }

  private drawCard(card: ActRun['card']): void {
    el('card').hidden = !card
    if (!card) return
    const src = `${import.meta.env.BASE_URL}props/field/${card.image}.png`
    if (el('card-image').getAttribute('src') !== src) el('card-image').setAttribute('src', src)
    write('card-text', card.text)
  }

  private drawBreath(breath: ActRun['breath']): void {
    el('breath').hidden = !breath
    if (!breath) return
    el('breath-air').style.transform = `scale(${0.3 + 0.7 * breath.size})`
    write('breath-word', breath.hold ? '吸' : '吐')
    write('breath-count', '●'.repeat(breath.done) + '○'.repeat(breath.times - breath.done))
  }

  private drawFloats(run: ActRun, above: (who: string) => Spot): void {
    for (const [line, node] of this.floats) if (!run.floats.includes(line as never)) { node.remove(); this.floats.delete(line) }
    for (const f of run.floats) {
      let node = this.floats.get(f)
      if (!node) {
        node = document.createElement('p')
        node.className = f.big ? 'float big' : 'float'
        node.textContent = f.text
        el('floats').append(node)
        this.floats.set(f, node)
      }
      const { x, y } = above(f.who)
      // 說話的人在畫面外時，字留在畫面邊上，見 .float
      node.style.setProperty('--x', `${Math.round(x)}px`)
      node.style.setProperty('--y', `${Math.round(y)}px`)
      node.classList.toggle('leaving', f.left < 0.25)
    }
  }

  /** 搖桿在手指下面；沒按的時候，在左下角留一個淡淡的圈告訴玩家可以按哪裡。 */
  private drawStick(free: boolean): void {
    const { stick } = this
    if (!stick) return
    const { base, knob, running } = stick
    const ring = el('stick')
    ring.hidden = !base && !free
    ring.classList.toggle('held', !!base)
    ring.classList.toggle('running', running)
    ring.style.transform = base ? `translate(${base.x}px, ${base.y}px)` : ''
    el('stick-knob').style.transform = `translate(${knob.x}px, ${knob.y}px)`
  }

  private clearFloats(): void {
    for (const node of this.floats.values()) node.remove()
    this.floats.clear()
  }

  private drawFoot({ hint, prompt, meter, def }: ActRun): void {
    const lesson = el('lesson')
    lesson.hidden = !hint
    if (hint) {
      for (const [part, text] of [['.by-keys', hint.text], ['.by-touch', (this.stick && hint.stick) ?? hint.touch ?? hint.text]] as const) {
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
    // 過場圖收起來的同一刻就可能開打，不能等下一次 draw
    this.drawCard(run.card)
    this.drawBreath(run.breath)
    this.drawFloats(run, above)
    this.drawFoot(run)
    el('stick').hidden = true
    el('bout').hidden = false
    document.body.classList.add('bouting')
    const { text, result } = scene.tell
    const { battle } = scene
    this.showBout(text, scene.awaiting, scene.move as Choice | null, result, ['attack', 'defend', ...battle.skills.map((s) => s.id)], (c) => battle.can(c))
    const qi = el('bout-qi')
    qi.hidden = !battle.skills.length
    if (!qi.children.length) qi.append(...Array.from({ length: BALANCE.qiMax }, () => document.createElement('i')))
    Array.from(qi.children).forEach((dot, i) => dot.classList.toggle('on', i < scene.qi))
    qi.setAttribute('aria-label', `${scene.qi} 口氣`)
    el('run-toggle').hidden = true
    el('bout-vitals').hidden = false
    for (const [side, who, max] of [['hero', run.hero.who, scene.battle.hero.stats.hp], ['foe', foe, scene.battle.enemy.stats.hp]] as const) {
      write(`bout-${side}-name`, CHARACTERS[who].name)
      el(`bout-${side}-hp`).style.transform = `scaleX(${scene.shown[side === 'foe' ? 'enemy' : 'hero'] / max})`
    }
  }

  private drawBout(drill: DrillPanel | null): void {
    el('bout').hidden = !drill
    document.body.classList.toggle('bouting', !!drill)
    el('bout-vitals').hidden = true
    el('bout-qi').hidden = true
    if (!drill) return
    this.showBout(drill.result ?? drill.tell, !drill.choice, drill.choice, !!drill.result)
  }

  /** 大字面板：動作描述或這一下的結果，加兩個指令。 */
  private showBout(text: string, awaiting: boolean, chosen: Choice | null, result: boolean, able: string[] = ['attack', 'defend'], can: (c: Choice) => boolean = () => true): void {
    write('bout-text', text)
    el('bout-text').classList.toggle('result', result)
    if (this.asking && !awaiting) this.tries++
    this.asking = awaiting
    el('bout-how').hidden = this.tries >= TAUGHT
    if (!able.includes(this.selected)) this.selected = 'attack'
    for (const choice of CHOICES) {
      const b = el<HTMLButtonElement>(`bout-${choice}`)
      b.hidden = !able.includes(choice)
      b.disabled = !awaiting || !can(choice)
      b.classList.toggle('selected', awaiting ? choice === this.selected : choice === chosen)
    }
  }
}

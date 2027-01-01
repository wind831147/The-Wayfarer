import { BALANCE, type BattleScene } from '../battle/index.ts'
import { CHARACTERS } from '../characters/index.ts'
import type { ActRun, DrillPanel } from '../content/acts/index.ts'
import type { Stick } from '../core/index.ts'
import { along, intoColumns, updown } from './cursor.ts'
import { InkView, type Spot } from './ink.ts'

/** 會出現在大字面板上的指令，順序就是電腦上由左到右。 */
const CHOICES = ['attack', 'defend', 'disrupt', 'renew'] as const
export type Choice = (typeof CHOICES)[number] | 'surge'
/** 招式多的時候，主畫面只留一顆「招式」，按了才攤開。back 是收起來。 */
type Key = Choice | 'moves' | 'back'
const KEYS = [...CHOICES, 'moves'] as const
/** 手機上由左到右：左手防禦、破勢（或招式），右手調息、攻擊。 */
const BY_THUMB: Key[] = ['defend', 'moves', 'disrupt', 'renew', 'attack']
/** 選過這麼多次，就不再寫怎麼操作。 */
const TAUGHT = 3
/** 大場比武在畫面上的位置：左邊由上到下，右邊只有攻擊。 */
const GRAND: Key[][] = [['moves', 'disrupt', 'defend'], ['attack']]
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
  selected: Key = 'attack'
  readonly ink = new InkView()
  /** 招式頁攤開時，由上到下有哪些；收起來是空的。 */
  private page: Key[] = []
  private listed = ''
  /** 仙劍式的版面：體力在兩個上角，中間整個讓給人。 */
  private grand = false
  private readonly floats = new Map<object, HTMLElement>()
  private flash = 0
  /** 選過幾次了。頭幾次把怎麼選、怎麼出手寫出來；大場比武的位置不一樣，另外算。 */
  private readonly tries = { small: 0, grand: 0 }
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
    el('goal').addEventListener('click', () => this.stir())
    el('run-toggle').addEventListener('click', (e) => {
      ;(e.currentTarget as HTMLElement).blur()
      this.running = !this.running
    })
    for (const key of KEYS) this.listen(el(`bout-${key}`), key)
  }

  private listen(b: HTMLElement, key: Key): void {
    b.addEventListener('click', () => {
      b.blur()
      this.selected = key
      const choice = this.confirm()
      if (choice) this.onChoice(choice)
    })
    b.addEventListener('pointerenter', () => { this.selected = key })
  }

  /** 按下現在選到的。翻開或收起招式頁時不出手，回傳 null。 */
  confirm(): Choice | null {
    const { selected } = this
    if (selected === 'moves') {
      this.page = this.page.length ? [] : [...(this.listed.split(' ') as Key[]), 'back']
      this.selected = this.page.find((k) => k !== 'back' && !el<HTMLButtonElement>(`move-${k}`).disabled) ?? (this.page.length ? 'back' : 'moves')
      return null
    }
    if (selected === 'back') {
      this.closePage()
      return null
    }
    return selected
  }

  /** 收起招式頁；本來就沒攤開回傳 false。 */
  closePage(): boolean {
    if (!this.page.length) return false
    this.page = []
    this.selected = 'moves'
    return true
  }

  /** 按鍵當作已經放開。 */
  release(): void {
    this.holding = false
    this.finger = null
  }

  /** 大字面板讓出來給人站的地方，從畫面第幾個像素到第幾個。電腦的面板在下面，手機的動作描述在上面、指令在兩個角落。 */
  get boutRoom(): Room {
    const page = el('bout-page')
    const top = el('bout-qi').hidden ? el('bout-vitals').firstElementChild as HTMLElement : el('bout-qi')
    if (this.grand) return { top: top.offsetTop + top.offsetHeight, bottom: page.hidden ? el('bout').offsetHeight - 24 : page.offsetTop }
    if (!page.hidden) return { top: this.stick ? el('bout-tell').offsetTop + el('bout-tell').offsetHeight : 0, bottom: el('bout').offsetTop + page.offsetTop }
    if (!this.stick) return { top: 0, bottom: el('bout').offsetTop }
    const tell = el('bout-tell')
    return { top: tell.offsetTop + tell.offsetHeight, bottom: el('bout-attack').offsetTop }
  }

  /** 左右照順序走；大場比武與招式頁的上下照畫面上的位置走。 */
  moveChoice(step: number, vertical = false): void {
    const { page, selected } = this
    const shown = (c: Key) => !el(`bout-${c}`).hidden
    if (vertical && page.length) this.selected = updown(intoColumns(page, getComputedStyle(el('bout-page')).gridTemplateColumns.split(' ').length), selected, step)
    else if (vertical && this.grand) this.selected = updown(GRAND.map((column) => column.filter(shown)), selected, step)
    else this.selected = along(page.length ? page : (this.stick || this.grand ? BY_THUMB : KEYS).filter(shown), selected, step)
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
    if (el('goal-text').textContent !== run.goal) this.stir()
    write('goal-text', run.goal)
    el('goal').hidden = !run.goal
    this.drawNotes(run)
    this.drawTally(run.tally)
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
    this.stir()
    el('notes').replaceChildren(...notes.map(({ flag, name, text }) => {
      const li = document.createElement('li')
      const b = document.createElement('b')
      b.textContent = name
      li.append(b, flags[flag] ? text : '')
      li.classList.toggle('known', !!flags[flag])
      return li
    }))
  }

  /** 收了幾個、還有幾個。 */
  private drawTally(tally: ActRun['tally']): void {
    const row = el('tally')
    row.hidden = !tally
    if (!tally) return
    const { icon, done, total } = tally
    row.dataset.icon = icon
    if (row.children.length !== total) row.replaceChildren(...Array.from({ length: total }, () => document.createElement('i')))
    Array.from(row.children).forEach((one, i) => one.classList.toggle('done', i < done))
    const label = `${done}／${total}`
    if (row.getAttribute('aria-label') !== label) row.setAttribute('aria-label', label)
  }

  /** 有新消息：下面那排攤開幾秒再收起來，動畫在樣式裡。點一下目標也會再攤開。 */
  private stir(): void {
    const notes = el('notes')
    notes.classList.remove('stir')
    void notes.offsetWidth // 重新觸發動畫
    notes.classList.add('stir')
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
    this.grand = scene.grand
    document.body.classList.toggle('grand', scene.grand)
    const { text, result } = scene.tell
    const { battle } = scene
    this.showBout(text, scene.awaiting, scene.move as Choice | null, result, ['attack', 'defend', ...(scene.grand && battle.skills.length > 1 ? ['moves'] : battle.skills.map((s) => s.id))], (c) => c === 'moves' || battle.can(c))
    this.drawPage(scene)
    // 一招都付不起時變淡，仍然可以打開看
    el('bout-moves').classList.toggle('dry', scene.awaiting && !battle.skills.some((s) => battle.can(s.id)))
    const qi = el('bout-qi')
    qi.hidden = !battle.skills.length
    if (!qi.children.length) qi.append(...Array.from({ length: BALANCE.qiMax }, () => document.createElement('i')))
    Array.from(qi.children).forEach((dot, i) => dot.classList.toggle('on', i < scene.qi))
    qi.setAttribute('aria-label', `${scene.qi} 口氣`)
    el('run-toggle').hidden = true
    el('bout-vitals').hidden = false
    for (const [side, who, max] of [['hero', run.hero.who, scene.battle.hero.stats.hp], ['foe', foe, scene.battle.enemy.stats.hp]] as const) {
      write(`bout-${side}-name`, CHARACTERS[who].name)
      write(`bout-${side}-num`, String(scene.shown[side === 'foe' ? 'enemy' : 'hero']))
      el(`bout-${side}-hp`).style.transform = `scaleX(${scene.shown[side === 'foe' ? 'enemy' : 'hero'] / max})`
    }
  }

  /** 招式頁：招名、要幾口氣、做什麼用。氣不夠的變暗。 */
  private drawPage({ grand, awaiting, battle }: BattleScene): void {
    const ids = grand && battle.skills.length > 1 ? battle.skills.map((s) => s.id).join(' ') : ''
    if (ids !== this.listed) {
      this.listed = ids
      this.page = []
      const button = (key: Key, ...inside: (string | HTMLElement)[]) => {
        const b = document.createElement('button')
        b.id = `move-${key}`
        b.tabIndex = -1
        b.append(...inside)
        this.listen(b, key)
        return b
      }
      const small = (tag: string, text: string) => Object.assign(document.createElement(tag), { textContent: text })
      el('bout-page').replaceChildren(...(ids ? [...battle.skills.map(({ id, name, cost, description }) => button(id as Key, small('b', name), Object.assign(small('em', '●'.repeat(cost)), { ariaLabel: `${cost} 口氣` }), small('small', description))), button('back', small('b', '返回'))] : []))
    }
    if (!awaiting) this.page = []
    el('bout-page').hidden = !this.page.length
    for (const key of this.page) {
      const b = el<HTMLButtonElement>(`move-${key}`)
      b.disabled = key !== 'back' && !battle.can(key)
      b.classList.toggle('selected', key === this.selected)
    }
  }

  private drawBout(drill: DrillPanel | null): void {
    el('bout').hidden = !drill
    document.body.classList.toggle('bouting', !!drill)
    document.body.classList.remove('grand')
    this.grand = false
    el('bout-vitals').hidden = true
    el('bout-qi').hidden = true
    if (!drill) { el('bout-page').hidden = true; return }
    this.showBout(drill.result ?? drill.tell, !drill.choice, drill.choice, !!drill.result)
  }

  /** 大字面板：動作描述或這一下的結果，加兩個指令。 */
  private showBout(text: string, awaiting: boolean, chosen: Choice | null, result: boolean, able: string[] = ['attack', 'defend'], can: (c: Key) => boolean = () => true): void {
    write('bout-text', text)
    el('bout-text').classList.toggle('result', result)
    const size = this.grand ? 'grand' : 'small'
    if (this.asking && !awaiting) this.tries[size]++
    this.asking = awaiting
    el('bout-how').hidden = this.tries[size] >= TAUGHT
    if (!able.includes(this.selected) && !this.page.includes(this.selected)) this.selected = able.includes('moves') && this.selected !== 'back' && !awaiting ? 'moves' : 'attack'
    for (const choice of KEYS) {
      const b = el<HTMLButtonElement>(`bout-${choice}`)
      b.hidden = !able.includes(choice)
      b.disabled = !awaiting || !can(choice)
      b.classList.toggle('selected', awaiting ? choice === this.selected || (choice === 'moves' && !!this.page.length) : choice === chosen || (choice === 'moves' && !!chosen && !(CHOICES.slice(0, 2) as string[]).includes(chosen)))
    }
  }
}

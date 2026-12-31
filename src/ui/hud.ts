import { BALANCE, type Battle, type BattleScene, type Command, type Popup } from '../battle/index.ts'
import { CHARACTERS, expToNext, type Intent, type Progress } from '../characters/index.ts'
import type { Dialogue } from '../content/dialogue/index.ts'
import { type ChapterDef, CHAPTERS } from '../content/story/index.ts'
import { ITEMS } from '../items/index.ts'
import { asset } from './asset.ts'
import { nextUsable } from './cursor.ts'
import { PortraitView } from './portraits.ts'

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const INTENTS: Record<Intent, string> = { strike: '攻擊', charge: '蓄力', heavy: '重擊', brace: '架盾', open: '站不穩' }
const BASIC: Record<string, { name: string; description: string }> = {
  attack: { name: '攻擊', description: `造成傷害，氣 +${BALANCE.qiAttack}` },
  defend: { name: '防禦', description: `減輕傷害，氣 +${BALANCE.qiGuard}；防住重擊可看破` },
  items: { name: '道具', description: '使用攜帶的道具' },
  back: { name: '返回', description: '回到指令' },
  flee: { name: '逃跑', description: '離開戰鬥，敵人會留在原地' },
}
const NUMERALS = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十']

/** 介面層的指令是否可按；items 與 back 只存在於選單。 */
function usable(battle: Battle, c: Command): boolean {
  if (c === 'back') return true
  if (c === 'items') return Object.keys(battle.bag).length > 0
  return battle.can(c)
}

export class Hud {
  onAuto: () => void = () => {}
  onChapter: (index: number) => void = () => {}
  onInteract: () => void = () => {}
  onMenu: () => void = () => {}
  onSystem: () => void = () => {}
  onCommand: (c: Command) => void = () => {}
  /** 戰鬥指令目前的游標。 */
  selected: Command = 'attack'
  private commandButtons: { id: Command; b: HTMLButtonElement; description: string }[] = []
  private battle: Battle | null = null
  private toastTimer = 0
  private lineKey = ''
  private readonly portrait = new PortraitView(el('portrait'), el('screen'))
  private readonly buttons: HTMLButtonElement[]

  constructor() {
    el('auto').addEventListener('click', (e) => {
      ;(e.currentTarget as HTMLElement).blur()
      this.onAuto()
    })
    el('open-menu').addEventListener('click', (e) => {
      ;(e.currentTarget as HTMLElement).blur()
      this.onMenu()
    })
    el('open-system').addEventListener('click', (e) => {
      ;(e.currentTarget as HTMLElement).blur()
      this.onSystem()
    })
    el('prompt').addEventListener('click', () => this.onInteract())
    el('dialogue').addEventListener('click', () => this.onInteract())
    this.buttons = CHAPTERS.map((ch, i) => {
      const b = document.createElement('button')
      b.textContent = ch.draft ? ch.title : ch.subtitle[0]
      b.title = ch.subtitle
      b.addEventListener('click', () => { b.blur(); this.onChapter(i) })
      el('chapters').append(b)
      return b
    })
  }

  showChapter(ch: ChapterDef): void {
    const index = ch.number - 1
    // 照關卡走的章節不報章名與地名，畫面上只有目標
    document.body.classList.toggle('story', !!ch.acts)
    if (ch.acts) return
    el('chapter-name').textContent = `第${NUMERALS[index]}章　${ch.title}`
    el('map-name').textContent = ch.subtitle
    this.buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(CHAPTERS[i] === ch)))
    const card = el('title-card')
    el('card-number').textContent = `第${NUMERALS[index]}章`
    el('card-season').textContent = ch.title
    el('card-name').textContent = ch.subtitle
    card.classList.remove('show')
    void card.offsetWidth // 重新觸發動畫
    card.classList.add('show')
  }

  /** guard 為擋住出口的頭目名稱。 */
  setProgress(done: number, total: number, guard: string | null): void {
    el('progress').textContent = done === total ? (guard ? `景點全數造訪，${guard}擋住了出口` : '景點全數造訪，前往光柱') : `景點 ${done} / ${total}`
  }

  setAuto(on: boolean): void {
    el('auto').setAttribute('aria-pressed', String(on))
    el('auto-label').textContent = on ? '停止自動行走' : '自動走完全程'
  }

  setPrompt(prompt: { name: string; x: number; y: number } | null): void {
    const p = el('prompt')
    p.hidden = !prompt
    if (!prompt) return
    el('prompt-name').textContent = prompt.name
    p.style.transform = `translate(${Math.round(prompt.x)}px, ${Math.round(prompt.y)}px) translate(-50%, -100%)`
  }

  /** 對話框的上緣在畫面第幾個像素。 */
  get dialogueTop(): number {
    return el('dialogue').offsetTop
  }

  setDialogue(d: Dialogue | null): void {
    document.body.classList.toggle('talking', d !== null)
    el('dialogue').hidden = d === null
    if (!d) {
      this.lineKey = ''
      return
    }
    const key = `${d.beat.id}:${d.index}`
    if (key !== this.lineKey) {
      this.lineKey = key
      const who = d.line.speaker ? CHARACTERS[d.line.speaker] : null
      el('dialogue').classList.toggle('narration', !who)
      el('speaker').textContent = who?.name ?? ''
      const { any, exact } = this.portrait.show(d.line)
      el('dialogue').classList.toggle('pictured', any)
      if (d.line.face && !exact) {
        const face = document.createElement('em')
        face.textContent = d.line.face
        el('speaker').append(face)
      }
      el('speaker').style.setProperty('--who', who?.appearance.color ?? 'transparent')
      // 螢幕報讀器一次讀整句，不跟著逐字更新
      el('line-full').textContent = who ? `${who.name}：${d.line.text}` : d.line.text
    }
    // 還沒出現的字先佔位子，換行從一開始就是最後的樣子
    el('line-shown').textContent = d.visible
    el('line-rest').textContent = d.line.text.slice(d.visible.length)
    el('next').classList.toggle('ready', d.complete)
  }

  /** 移動指令游標，跳過目前不能用的指令。 */
  moveCommand(scene: BattleScene, step: number): void {
    this.selected = nextUsable(this.commandButtons.map((c) => c.id), this.selected, step, (c) => usable(scene.battle, c))
  }

  /** 執行游標所在的指令；道具會先展開清單。 */
  confirm(): void {
    if (!this.battle) return
    if (this.selected === 'items') this.buildCommands(this.battle, true)
    else if (this.selected === 'back') this.closeItems()
    else {
      const c = this.selected
      if (c.startsWith('item:')) this.buildCommands(this.battle, false)
      this.onCommand(c)
    }
  }

  closeItems(): void {
    if (!this.battle || !this.commandButtons.some((c) => c.id === 'back')) return
    this.buildCommands(this.battle, false)
    this.selected = 'items'
  }

  private buildCommands(battle: Battle, items: boolean): void {
    this.battle = battle
    const all = battle.commands
    const list = items
      ? [...all.filter((c) => c.startsWith('item:')), 'back']
      : [...all.filter((c) => !c.startsWith('item:') && c !== 'flee'), 'items', 'flee']
    this.selected = list.find((c) => usable(battle, c)) ?? list[0]
    this.commandButtons = list.map((id) => {
      const skill = battle.skills.find((s) => s.id === id)
      const item = id.startsWith('item:') ? ITEMS[id.slice(5)] : undefined
      const def = skill ?? item ?? BASIC[id]
      const b = document.createElement('button')
      b.textContent = def.name
      const note = skill ? `氣 ${skill.cost}` : item ? `×${battle.bag[item.id]}` : ''
      if (note) {
        const small = document.createElement('small')
        small.textContent = note
        b.append(small)
      }
      b.addEventListener('click', () => {
        b.blur()
        this.selected = id
        this.confirm()
      })
      b.addEventListener('pointerenter', () => { if (!b.disabled) this.selected = id })
      return { id, b, description: def.description }
    })
    el('commands').replaceChildren(...this.commandButtons.map((c) => c.b))
  }

  setBattle(scene: BattleScene | null, foe = { x: 0, y: 0 }, auto = false): void {
    if (scene && scene.battle !== this.battle) this.buildCommands(scene.battle, false)
    if (!scene) this.battle = null
    document.body.classList.toggle('fighting', scene !== null)
    el('battle').hidden = !scene
    if (!scene) return
    const { hero, enemy } = scene.battle
    // 內容沒變就不寫入，避免報讀器重複朗讀
    const text = (id: string, value: string) => { if (el(id).textContent !== value) el(id).textContent = value }
    const bar = (id: string, hp: number, max: number) => {
      el(id).style.transform = `scaleX(${hp / max})`
      el(id).classList.toggle('low', hp / max < 0.3)
    }
    text('foe-name', enemy.def.name)
    text('foe-hp-text', `${scene.shown.enemy} / ${enemy.stats.hp}`)
    bar('foe-hp', scene.shown.enemy, enemy.stats.hp)
    text('hero-name', hero.def.name)
    text('hero-hp-text', `${scene.shown.hero} / ${hero.stats.hp}`)
    bar('hero-hp', scene.shown.hero, hero.stats.hp)
    text('battle-message', scene.message)
    text('intent', `下一步：${INTENTS[scene.intent]}`)
    el('intent').dataset.intent = scene.intent
    el('intent').style.visibility = scene.awaiting ? 'visible' : 'hidden'
    // 窄螢幕上不讓血條超出畫面
    const half = el('foe').offsetWidth / 2 + 12
    const x = Math.min(el('screen').clientWidth - half, Math.max(half, foe.x))
    el('foe').style.transform = `translate(${Math.round(x)}px, ${Math.round(foe.y)}px) translate(-50%, -100%)`
    text('qi', `氣 ${'●'.repeat(scene.qi)}${'○'.repeat(BALANCE.qiMax - scene.qi)}`)
    // 氣用掉後原本選的技能可能不能用，游標退回攻擊
    if (scene.awaiting && !usable(scene.battle, this.selected)) this.selected = 'attack'
    for (const { id, b, description } of this.commandButtons) {
      b.disabled = !scene.awaiting || auto || !usable(scene.battle, id)
      const on = id === this.selected && !auto
      b.classList.toggle('selected', on)
      if (on) text('command-hint', scene.awaiting ? description : '')
    }
    if (auto) text('command-hint', '自動戰鬥中')
  }

  setVital(p: Progress): void {
    const value = `${p.level} 級　體力 ${p.hp} / ${p.stats.hp}　經驗 ${p.exp} / ${expToNext(p.level)}`
    if (el('vital-line').textContent !== value) el('vital-line').textContent = value
  }

  popup({ text, tone }: Popup, x: number, y: number): void {
    const p = document.createElement('span')
    p.className = `popup ${tone}`
    p.textContent = text
    p.style.left = `${x}px`
    p.style.top = `${y}px`
    p.addEventListener('animationend', () => p.remove())
    el('screen').append(p)
  }

  /** 翻開的冊子，浮在對話上方。 */
  setPage(page: { image: string; aside: string } | null): void {
    el('page').hidden = !page
    document.body.classList.toggle('paged', !!page)
    if (!page) return
    el('page').dataset.sheet = page.image
    const src = asset(`paper/${page.image}`)
    if (el('page-image').getAttribute('src') !== src) el('page-image').setAttribute('src', src)
    if (el('page-aside').textContent !== page.aside) el('page-aside').textContent = page.aside
  }

  /** 依序顯示一則或多則訊息；icon 是前面放哪一張圖示。新的呼叫會取代還沒播完的。 */
  toast(...texts: (string | { text: string; icon: string })[]): void {
    clearTimeout(this.toastTimer)
    const t = el('toast')
    const [first, ...rest] = texts
    if (first === undefined) {
      t.classList.remove('show')
      return
    }
    const { text, icon } = typeof first === 'string' ? { text: first, icon: null } : first
    t.textContent = text
    if (icon) {
      const img = document.createElement('img')
      img.src = asset(`icons/${icon}`)
      img.alt = ''
      t.prepend(img)
    }
    t.classList.add('show')
    this.toastTimer = window.setTimeout(() => this.toast(...rest), 1800 + text.length * 70)
  }

  /** slow 是一段故事結束時，慢慢暗下去。 */
  fade(out: boolean, slow = false): Promise<void> {
    el('fade').classList.toggle('slow', slow)
    el('fade').classList.toggle('on', out)
    return new Promise((r) => setTimeout(r, slow ? 1800 : 450))
  }
}

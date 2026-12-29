import { CHARACTERS } from '../content/characters.ts'
import { CHAPTERS } from '../content/story.ts'
import type { ChapterDef } from '../content/types.ts'
import type { BattleScene, Popup } from './battle-scene.ts'
import { BALANCE, type Command, type Intent } from './battle.ts'
import { expToNext, type Progress } from './progress.ts'
import type { Dialogue } from './dialogue.ts'

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const INTENTS: Record<Intent, string> = { strike: '攻擊', charge: '蓄力', heavy: '重擊', brace: '架盾' }
const BASIC: Record<string, { name: string; description: string }> = {
  attack: { name: '攻擊', description: `造成傷害，氣 +${BALANCE.qiAttack}` },
  defend: { name: '防禦', description: `減輕傷害，氣 +${BALANCE.qiGuard}；防住重擊可看破` },
  flee: { name: '逃跑', description: '離開戰鬥，敵人會留在原地' },
}
const NUMERALS = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十']

export class Hud {
  onAuto: () => void = () => {}
  onChapter: (index: number) => void = () => {}
  onInteract: () => void = () => {}
  onCommand: (c: Command) => void = () => {}
  /** 戰鬥指令目前的游標。 */
  selected: Command = 'attack'
  private commandButtons: { id: Command; b: HTMLButtonElement; description: string }[] = []
  private toastTimer = 0
  private lineKey = ''
  private readonly buttons: HTMLButtonElement[]

  constructor() {
    el('auto').addEventListener('click', (e) => {
      ;(e.currentTarget as HTMLElement).blur()
      this.onAuto()
    })
    el('prompt').addEventListener('click', () => this.onInteract())
    el('dialogue').addEventListener('click', () => this.onInteract())
    this.buttons = CHAPTERS.map((ch, i) => {
      const b = document.createElement('button')
      b.textContent = ch.title
      b.title = `第${NUMERALS[i]}章 ${ch.subtitle}`
      b.addEventListener('click', () => { b.blur(); this.onChapter(i) })
      el('chapters').append(b)
      return b
    })
  }

  showChapter(ch: ChapterDef): void {
    const index = ch.number - 1
    el('chapter-name').textContent = `第${NUMERALS[index]}章　${ch.title}`
    el('map-name').textContent = ch.subtitle
    this.buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)))
    const card = el('title-card')
    el('card-number').textContent = `第${NUMERALS[index]}章`
    el('card-season').textContent = ch.title
    el('card-name').textContent = ch.subtitle
    card.classList.remove('show')
    void card.offsetWidth // 重新觸發動畫
    card.classList.add('show')
  }

  setProgress(done: number, total: number): void {
    el('progress').textContent = done === total ? '景點全數造訪，前往光柱' : `景點 ${done} / ${total}`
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
      el('speaker').style.setProperty('--who', who?.appearance.color ?? 'transparent')
      // 螢幕報讀器一次讀整句，不跟著逐字更新
      el('line-full').textContent = who ? `${who.name}：${d.line.text}` : d.line.text
    }
    el('line').textContent = d.visible
    el('next').classList.toggle('ready', d.complete)
  }

  /** 移動指令游標，跳過目前不能用的指令。 */
  moveCommand(scene: BattleScene, step: number): void {
    const { battle } = scene
    const list = battle.commands
    let i = list.indexOf(this.selected)
    do i = (i + step + list.length) % list.length
    while (!battle.can(list[i]))
    this.selected = list[i]
  }

  /** 每場戰鬥依可用技能重建指令按鈕。 */
  private buildCommands(scene: BattleScene): void {
    this.selected = 'attack'
    this.commandButtons = scene.battle.commands.map((id) => {
      const skill = scene.battle.skills.find((s) => s.id === id)
      const b = document.createElement('button')
      b.textContent = skill?.name ?? BASIC[id].name
      if (skill) {
        const cost = document.createElement('small')
        cost.textContent = `氣 ${skill.cost}`
        b.append(cost)
      }
      b.addEventListener('click', () => {
        b.blur()
        this.selected = id
        this.onCommand(id)
      })
      b.addEventListener('pointerenter', () => { if (!b.disabled) this.selected = id })
      return { id, b, description: skill?.description ?? BASIC[id].description }
    })
    el('commands').replaceChildren(...this.commandButtons.map((c) => c.b))
  }

  setBattle(scene: BattleScene | null, foe = { x: 0, y: 0 }, auto = false): void {
    if (scene && el('battle').hidden) this.buildCommands(scene)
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
    const x = Math.min(document.documentElement.clientWidth - half, Math.max(half, foe.x))
    el('foe').style.transform = `translate(${Math.round(x)}px, ${Math.round(foe.y)}px) translate(-50%, -100%)`
    text('qi', `氣 ${'●'.repeat(scene.qi)}${'○'.repeat(BALANCE.qiMax - scene.qi)}`)
    // 氣用掉後原本選的技能可能不能用，游標退回攻擊
    if (scene.awaiting && !scene.battle.can(this.selected)) this.selected = 'attack'
    for (const { id, b, description } of this.commandButtons) {
      b.disabled = !scene.awaiting || auto || !scene.battle.can(id)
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
    document.body.append(p)
  }

  /** 依序顯示一則或多則訊息；新的呼叫會取代還沒播完的。 */
  toast(...texts: string[]): void {
    clearTimeout(this.toastTimer)
    const t = el('toast')
    const [text, ...rest] = texts
    if (text === undefined) {
      t.classList.remove('show')
      return
    }
    t.textContent = text
    t.classList.add('show')
    this.toastTimer = window.setTimeout(() => this.toast(...rest), 1400 + text.length * 55)
  }

  fade(out: boolean): Promise<void> {
    el('fade').classList.toggle('on', out)
    return new Promise((r) => setTimeout(r, 450))
  }
}

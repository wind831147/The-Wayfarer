import { CHARACTERS } from '../content/characters.ts'
import { CHAPTERS } from '../content/story.ts'
import type { ChapterDef } from '../content/types.ts'
import type { BattleScene, Popup } from './battle-scene.ts'
import type { Command, Intent } from './battle.ts'
import type { Dialogue } from './dialogue.ts'

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const INTENTS: Record<Intent, string> = { strike: '攻擊', charge: '蓄力', heavy: '重擊' }
const NUMERALS = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十']

export class Hud {
  onAuto: () => void = () => {}
  onChapter: (index: number) => void = () => {}
  onInteract: () => void = () => {}
  onCommand: (c: Command) => void = () => {}
  /** 戰鬥指令目前的游標。 */
  selected: Command = 'attack'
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
    for (const c of ['attack', 'defend'] as const) {
      el(`cmd-${c}`).addEventListener('click', (e) => {
        ;(e.currentTarget as HTMLElement).blur()
        this.selected = c
        this.onCommand(c)
      })
    }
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

  switchCommand(): void {
    this.selected = this.selected === 'attack' ? 'defend' : 'attack'
  }

  setBattle(scene: BattleScene | null, foe = { x: 0, y: 0 }, auto = false): void {
    if (scene && el('battle').hidden) this.selected = 'attack'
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
    text('intent', `下一步：${INTENTS[scene.battle.intent]}`)
    el('intent').dataset.intent = scene.battle.intent
    el('intent').style.visibility = scene.awaiting ? 'visible' : 'hidden'
    // 窄螢幕上不讓血條超出畫面
    const half = el('foe').offsetWidth / 2 + 12
    const x = Math.min(document.documentElement.clientWidth - half, Math.max(half, foe.x))
    el('foe').style.transform = `translate(${Math.round(x)}px, ${Math.round(foe.y)}px) translate(-50%, -100%)`
    for (const c of ['attack', 'defend'] as const) {
      const b = el<HTMLButtonElement>(`cmd-${c}`)
      b.disabled = !scene.awaiting || auto
      b.classList.toggle('selected', c === this.selected && !auto)
    }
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

  toast(text: string): void {
    const t = el('toast')
    t.textContent = text
    t.classList.add('show')
    clearTimeout(this.toastTimer)
    this.toastTimer = window.setTimeout(() => t.classList.remove('show'), 1800)
  }

  fade(out: boolean): Promise<void> {
    el('fade').classList.toggle('on', out)
    return new Promise((r) => setTimeout(r, 450))
  }
}

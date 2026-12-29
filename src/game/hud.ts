import { CHARACTERS } from '../content/characters.ts'
import { CHAPTERS } from '../content/story.ts'
import type { ChapterDef } from '../content/types.ts'
import type { Dialogue } from './dialogue.ts'

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const NUMERALS = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十']

export class Hud {
  onAuto: () => void = () => {}
  onChapter: (index: number) => void = () => {}
  onInteract: () => void = () => {}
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

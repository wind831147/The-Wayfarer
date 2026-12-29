import { EQUIPMENT } from '../content/equipment.ts'
import { ITEMS } from '../content/items.ts'
import type { EquipmentDef, EquipSlot, Stats } from '../content/types.ts'
import { iconFor } from '../render/icons.ts'
import { SLOTS } from './inventory.ts'
import { expToNext, type Progress } from './progress.ts'

const SLOT_NAMES: Record<EquipSlot, string> = { weapon: '武器', body: '身體', head: '頭部', accessory: '飾品' }
const STAT_NAMES: Record<keyof Stats, string> = { hp: '體力', atk: '攻擊', def: '防禦', spd: '速度' }
const RARITY: Record<EquipmentDef['rarity'], string> = { common: '普通', rare: '稀有', epic: '史詩', legendary: '傳說' }
const STATS = Object.keys(STAT_NAMES) as (keyof Stats)[]

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text) node.textContent = text
  return node
}

function modifiers(mods: Partial<Stats>): string {
  return STATS.filter((k) => mods[k]).map((k) => `${STAT_NAMES[k]} ${mods[k]! > 0 ? '+' : '−'}${Math.abs(mods[k]!)}`).join('　')
}

/** 背包視窗：左側能力與裝備欄，右側持有的裝備與道具。 */
export class Menu {
  private readonly dialog = el<HTMLDialogElement>('menu')
  private readonly progress: Progress

  constructor(progress: Progress) {
    this.progress = progress
    el('menu-close').addEventListener('click', () => this.dialog.close())
    this.dialog.addEventListener('click', (e) => { if (e.target === this.dialog) this.dialog.close() })
    this.dialog.addEventListener('keydown', (e) => this.navigate(e))
  }

  get open(): boolean {
    return this.dialog.open
  }

  toggle(): void {
    if (this.dialog.open) {
      this.dialog.close()
      return
    }
    this.draw()
    this.dialog.showModal()
    this.entries()[0]?.focus()
  }

  private entries(): HTMLButtonElement[] {
    return [...this.dialog.querySelectorAll<HTMLButtonElement>('.entry')]
  }

  /** 方向鍵在清單中移動；Enter、空白鍵與 Tab 沿用瀏覽器行為。 */
  private navigate(e: KeyboardEvent): void {
    const step = ['ArrowDown', 'KeyS'].includes(e.code) ? 1 : ['ArrowUp', 'KeyW'].includes(e.code) ? -1 : 0
    if (!step) return
    e.preventDefault()
    const list = this.entries()
    const at = list.indexOf(document.activeElement as HTMLButtonElement)
    list[(at + step + list.length) % list.length]?.focus()
  }

  private draw(focusId?: string): void {
    const { progress } = this
    const { inventory } = progress
    el('menu-level').textContent = `${progress.def.name}　${progress.level} 級　經驗 ${progress.exp} / ${expToNext(progress.level)}`
    el('menu-slots').replaceChildren(...SLOTS.map((slot) => {
      const id = inventory.equipped[slot]
      const row = make('li')
      row.append(make('span', 'slot', SLOT_NAMES[slot]), id ? this.icon(id) : make('span', 'icon empty'), make('span', id ? '' : 'muted', id ? EQUIPMENT[id].name : '未裝備'))
      return row
    }))
    const gear = [...inventory.gear].sort((a, b) => SLOTS.indexOf(EQUIPMENT[a].slot) - SLOTS.indexOf(EQUIPMENT[b].slot))
    el('menu-gear').replaceChildren(...gear.map((id) => this.gearEntry(id)))
    const items = Object.keys(inventory.bag)
    el('menu-items').replaceChildren(...(items.length ? items.map((id) => this.itemEntry(id)) : [make('p', 'muted', '還沒有道具，擊退敵人有機會獲得')]))
    this.preview()
    this.describe('')
    if (focusId) this.entries().find((b) => b.dataset.id === focusId)?.focus()
  }

  private icon(id: string): HTMLElement {
    const box = make('span', `icon ${EQUIPMENT[id]?.rarity ?? ''}`)
    const img = make('img')
    img.src = iconFor(id)
    img.alt = ''
    box.append(img)
    return box
  }

  private entry(id: string, name: string, detail: string, tag: string, hover: () => void, use: () => void): HTMLElement {
    const b = make('button', 'entry')
    b.dataset.id = id
    const body = make('span', 'body')
    body.append(make('span', 'name', name), make('span', 'detail', detail))
    b.append(this.icon(id), body, make('span', 'tag', tag))
    b.addEventListener('focus', hover)
    b.addEventListener('pointerenter', () => b.focus())
    b.addEventListener('click', () => {
      use()
      this.draw(id)
    })
    return b
  }

  private gearEntry(id: string): HTMLElement {
    const def = EQUIPMENT[id]
    const { inventory } = this.progress
    const worn = inventory.equipped[def.slot] === id
    const b = this.entry(id, def.name, modifiers(def.modifiers), worn ? '裝備中' : '', () => {
      this.preview(inventory.compare(id))
      this.describe(`${RARITY[def.rarity]}${SLOT_NAMES[def.slot]}。${def.description}（${worn ? '點選脫下' : '點選裝備'}）`)
    }, () => this.progress.toggleGear(id))
    b.setAttribute('aria-pressed', String(worn))
    return b
  }

  private itemEntry(id: string): HTMLElement {
    const def = ITEMS[id]
    const usable = this.progress.canUse(id)
    const b = this.entry(id, def.name, def.description, `×${this.progress.inventory.bag[id]}`, () => {
      this.preview()
      this.describe(usable ? '點選使用' : def.effect.kind === 'qi' ? '只能在戰鬥中使用' : '體力已經全滿')
    }, () => this.progress.useItem(id))
    // 不用 disabled：仍可停留查看為什麼不能用
    b.setAttribute('aria-disabled', String(!usable))
    return b
  }

  private preview(diff: Partial<Stats> = {}): void {
    const { stats, hp } = this.progress
    el('menu-stats').replaceChildren(...STATS.map((k) => {
      const row = make('li')
      row.append(make('span', 'muted', STAT_NAMES[k]), make('span', '', k === 'hp' ? `${hp} / ${stats.hp}` : String(stats[k])))
      const d = diff[k] ?? 0
      row.append(make('span', d > 0 ? 'up' : d < 0 ? 'down' : '', d ? `${d > 0 ? '▲' : '▼'} ${stats[k] + d}` : ''))
      return row
    }))
  }

  private describe(text: string): void {
    el('menu-description').textContent = text
  }
}

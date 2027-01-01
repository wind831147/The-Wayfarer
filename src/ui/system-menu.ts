import { CHOICES, easier, type KeyValue, saveSettings, type Settings } from '../core/index.ts'
import { asset } from './asset.ts'
import { arrowFocus } from './focus.ts'

const LABELS: { [K in keyof Settings]: { title: string; names: Record<Settings[K], string> } } = {
  quality: { title: '畫質', names: { high: '高', medium: '中', low: '低' } },
  text: { title: '文字速度', names: { normal: '普通', fast: '快', instant: '立即' } },
  blur: { title: '景深模糊', names: { on: '開', off: '關' } },
  sound: { title: '聲音', names: { on: '開', off: '關' } },
}

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

/** 系統選單：設定與回到標題。 */
export class SystemMenu {
  onChange: (settings: Settings) => void = () => {}
  onTitle: () => void = () => {}
  onPicture: (id: string) => void = () => {}
  /** 沒有接就不顯示那顆按鈕（開發網址不存檔）。 */
  onMove: (() => void) | null = null
  onLog: () => void = () => {}
  /** 玩家自己選了畫質或景深模糊。 */
  onQuality: () => void = () => {}
  readonly settings: Settings
  private readonly storage: KeyValue | null
  private readonly dialog = el<HTMLDialogElement>('system')

  constructor(settings: Settings, storage: KeyValue | null) {
    this.settings = settings
    this.storage = storage
    el('system-close').addEventListener('click', () => this.dialog.close())
    this.dialog.addEventListener('click', (e) => { if (e.target === this.dialog) this.dialog.close() })
    el('to-title').addEventListener('click', () => {
      this.dialog.close()
      this.onTitle()
    })
    el('system-log').addEventListener('click', () => {
      this.dialog.close()
      this.onLog()
    })
    el('system-move').addEventListener('click', () => {
      this.dialog.close()
      this.onMove?.()
    })
    arrowFocus(this.dialog, 'button')
    for (const key of Object.keys(CHOICES) as (keyof Settings)[]) el('settings').append(this.row(key))
    this.draw()
  }

  get open(): boolean {
    return this.dialog.open
  }

  /** pictures 是手上可以重看的圖；spoken 是這一關有沒有說過話可以回看。 */
  show(fromTitle: boolean, pictures: { id: string; name: string; icon: string }[] = [], spoken = false): void {
    el('system-title').textContent = fromTitle ? '設定' : '選單'
    el('system-close-label').textContent = fromTitle ? '返回' : '繼續遊戲'
    el('to-title').hidden = fromTitle
    el('system-log').hidden = !spoken
    el('system-pictures').replaceChildren(...pictures.map(({ id, name, icon }) => {
      const b = document.createElement('button')
      const image = document.createElement('img')
      image.src = asset(`icons/${icon}`)
      image.alt = ''
      b.append(image, `看${name}`)
      b.addEventListener('click', () => {
        this.dialog.close()
        this.onPicture(id)
      })
      return b
    }))
    el('system-move').hidden = !this.onMove
    this.dialog.showModal()
    el('system-close').focus()
  }

  private row<K extends keyof Settings>(key: K): HTMLElement {
    const group = document.createElement('div')
    group.className = 'setting'
    group.setAttribute('role', 'group')
    group.setAttribute('aria-label', LABELS[key].title)
    const title = document.createElement('span')
    title.textContent = LABELS[key].title
    group.append(title)
    for (const value of CHOICES[key] as readonly string[] as readonly Settings[K][]) {
      const b = document.createElement('button')
      b.textContent = LABELS[key].names[value]
      b.dataset.key = key
      b.dataset.value = value
      b.addEventListener('click', () => {
        if (key === 'quality' || key === 'blur') this.onQuality()
        this.set(key, value)
      })
      group.append(b)
    }
    return group
  }

  private set<K extends keyof Settings>(key: K, value: Settings[K]): void {
    this.settings[key] = value
    saveSettings(this.storage, this.settings)
    this.draw()
    this.onChange(this.settings)
  }

  /** 手機跑不動，畫質降一級並記住。已經最低就不動。 */
  easeQuality(): void {
    const lower = CHOICES.quality[CHOICES.quality.indexOf(this.settings.quality) + 1]
    if (lower) this.set('quality', lower)
  }

  /** 電腦跑不動，調低一項並記住。已經最省就回傳 false。 */
  ease(ratio: number): boolean {
    const change = easier(this.settings, ratio)
    if (!change) return false
    for (const key of Object.keys(change) as (keyof Settings)[]) this.set(key, change[key]!)
    return true
  }

  private draw(): void {
    for (const b of this.dialog.querySelectorAll<HTMLButtonElement>('[data-key]')) {
      b.setAttribute('aria-pressed', String(this.settings[b.dataset.key as keyof Settings] === b.dataset.value))
    }
  }
}

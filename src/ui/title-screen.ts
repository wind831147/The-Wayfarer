import { CHAPTERS } from '../content/story/index.ts'
import type { LoadResult } from '../save/index.ts'
import { arrowFocus } from './focus.ts'

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

export class TitleScreen {
  onContinue: () => void = () => {}
  onNew: () => void = () => {}
  onSettings: () => void = () => {}
  private hasSave = false
  private confirming = false

  constructor() {
    arrowFocus(el('title'), 'button')
    el('title-continue').addEventListener('click', () => this.onContinue())
    el('title-settings').addEventListener('click', () => this.onSettings())
    el('title-cancel').addEventListener('click', () => {
      this.confirm(false)
      el('title-new').focus()
    })
    el('title-new').addEventListener('click', () => {
      // 已有存檔時要再確認一次，避免誤觸蓋掉進度
      if (this.hasSave && !this.confirming) this.confirm(true)
      else this.onNew()
    })
  }

  show(save: LoadResult): void {
    this.hasSave = save.status === 'ok'
    document.body.classList.add('at-title')
    el('title').hidden = false
    el('title-continue').hidden = !this.hasSave
    this.confirm(false)
    if (save.status === 'ok') {
      const ch = CHAPTERS.find((c) => c.id === save.data.chapter)!
      // 照關卡走的章節沒有等級，寫停在哪一關
      const act = ch.acts?.find((a) => a.id === save.data.act)
      el('title-note').textContent = `${ch.title}・${ch.subtitle}　${act ? act.title : `${save.data.level} 級`}　${new Date(save.data.savedAt).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`
    } else el('title-note').textContent = save.status === 'broken' ? '先前的存檔無法讀取。只要不清除瀏覽器資料，備份都會留著。' : ''
    ;(this.hasSave ? el('title-continue') : el('title-new')).focus()
  }

  hide(): void {
    document.body.classList.remove('at-title')
    el('title').hidden = true
  }

  private confirm(on: boolean): void {
    this.confirming = on
    el('title-new').textContent = on ? '確定重新開始' : '新的旅程'
    el('title-cancel').hidden = !on
    el('title-continue').hidden = on || !this.hasSave
    el('title-settings').hidden = on
    el('title-warning').hidden = !on
  }
}

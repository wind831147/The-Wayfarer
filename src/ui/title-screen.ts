import type { LoadResult } from '../save/index.ts'
import { arrowFocus } from './focus.ts'
import { describeSave } from './save-note.ts'

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

/** 剛問完要不要重新開始，這段時間不收「確定」：連點兩下不能蓋掉進度。 */
const SURE = 700

export class TitleScreen {
  onContinue: () => void = () => {}
  onNew: () => void = () => {}
  onSettings: () => void = () => {}
  /** 還沒有進度時寫的一行。 */
  newcomer = ''
  private hasSave = false
  private confirming = false
  private asked = 0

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
      else if (!this.confirming || performance.now() - this.asked > SURE) this.onNew()
    })
  }

  show(save: LoadResult): void {
    this.hasSave = save.status === 'ok'
    document.body.classList.add('at-title')
    el('title').hidden = false
    el('title-continue').hidden = !this.hasSave
    this.confirm(false)
    if (save.status === 'ok') {
      el('title-note').textContent = describeSave(save.data)
    } else el('title-note').textContent = save.status === 'broken' ? '先前的存檔無法讀取。只要不清除瀏覽器資料，備份都會留著。' : this.newcomer
    ;(this.hasSave ? el('title-continue') : el('title-new')).focus()
  }

  hide(): void {
    document.body.classList.remove('at-title')
    el('title').hidden = true
  }

  private confirm(on: boolean): void {
    this.confirming = on
    this.asked = performance.now()
    el('title-new').textContent = on ? '確定重新開始' : '新的旅程'
    el('title-cancel').hidden = !on
    el('title-continue').hidden = on || !this.hasSave
    el('title-settings').hidden = on
    el('title-warning').hidden = !on
    if (on) el('title-cancel').focus()
  }
}

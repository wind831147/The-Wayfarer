import { packSave, type SaveData, type SaveStore, unpackSave, type Unreadable } from '../save/index.ts'
import { arrowFocus } from './focus.ts'
import { describeSave } from './save-note.ts'

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const WHY: Record<Unreadable, string> = {
  empty: '剪貼簿是空的。先在另一邊按「複製」，再回來貼上。',
  other: '這不是《不還客》的進度。先在另一邊按「複製」，再回來貼上。',
  broken: '這段進度少了一截，或是被改過。請在另一邊重新複製整段。',
  newer: '那一份是比較新的版本存的。先把這裡的遊戲關掉再打開，更新以後再貼一次。',
}

/** 把進度搬到另一支手機或另一個瀏覽器：一邊複製，一邊貼上。貼上只先看，玩家確認才換。 */
export class MoveDialog {
  /** 換成這一份進度；存不進去時回傳 false。 */
  onReplace: (data: SaveData) => boolean = () => false
  /** 換回搬移前的那一份。 */
  onSwapBack: () => boolean = () => false
  private readonly saves: SaveStore
  private readonly dialog = el<HTMLDialogElement>('move')
  private readonly text = el<HTMLTextAreaElement>('move-text')
  private incoming: SaveData | null = null

  constructor(saves: SaveStore) {
    this.saves = saves
    const click = (id: string, act: () => void) => el(id).addEventListener('click', act)
    click('move-copy', () => void this.copy())
    click('move-paste', () => void this.paste())
    click('move-yes', () => this.finish(this.onReplace(this.incoming!)))
    click('move-no', () => { this.ask(null); this.say('沒有換，進度和原來一樣。') })
    click('move-back', () => this.finish(this.onSwapBack()))
    click('move-close', () => this.dialog.close())
    this.dialog.addEventListener('click', (e) => { if (e.target === this.dialog) this.dialog.close() })
    this.text.addEventListener('input', () => { if (!this.text.readOnly) this.read(this.text.value) })
    arrowFocus(this.dialog, 'button')
  }

  get open(): boolean {
    return this.dialog.open
  }

  show(): void {
    const now = this.now
    const { replaced } = this.saves
    el('move-here').textContent = now ? describeSave(now) : '這裡還沒有進度。'
    el<HTMLButtonElement>('move-copy').disabled = !now
    if (replaced) el('move-back-note').textContent = describeSave(replaced)
    this.ask(null)
    this.say('')
    this.dialog.showModal()
    el(now ? 'move-copy' : 'move-paste').focus()
  }

  private get now(): SaveData | null {
    const save = this.saves.load()
    return save.status === 'ok' ? save.data : null
  }

  private async copy(): Promise<void> {
    const packed = packSave(this.now!)
    try {
      await navigator.clipboard.writeText(packed)
    } catch {
      // 瀏覽器不給直接複製：把字攤開來選好
      this.box(packed)
      this.text.select()
      if (!document.execCommand('copy')) { this.say('按住下面的字，選「拷貝」。'); return }
      this.box(null)
    }
    this.say('複製好了。到另一支手機或另一個瀏覽器打開遊戲，在同一個地方按「貼上」。')
  }

  private async paste(): Promise<void> {
    let text: string
    try {
      text = await navigator.clipboard.readText()
    } catch {
      this.box('')
      this.say('按住下面的框，選「貼上」。')
      this.text.focus()
      return
    }
    this.read(text)
  }

  private read(text: string): void {
    const result = unpackSave(text)
    if ('problem' in result) { this.say(WHY[result.problem], true); return }
    this.say('')
    this.ask(result.data)
  }

  /** 問要不要換成這一份；null 是回到一開始的樣子。 */
  private ask(incoming: SaveData | null): void {
    this.incoming = incoming
    this.box(null)
    this.turnTo(incoming ? 'move-confirm' : 'move-start')
    if (!incoming) return
    const now = this.now
    el('move-incoming').textContent = describeSave(incoming)
    el('move-now').textContent = now ? `現在的是「${describeSave(now)}」。會留一份備份，之後可以換回來。` : ''
    el('move-no').focus()
  }

  /** 攤開給人選字或貼上的框；null 是收起來。 */
  private box(text: string | null): void {
    this.turnTo(text === null ? 'move-start' : 'move-text')
    this.text.value = text ?? ''
    this.text.readOnly = !!text
  }

  /** 一次只看到一段，小螢幕才放得下。 */
  private turnTo(part: 'move-start' | 'move-confirm' | 'move-text'): void {
    for (const id of ['move-start', 'move-confirm', 'move-text']) el(id).hidden = id !== part
    el('move-foot').hidden = part === 'move-confirm'
    el('move-back').hidden = part !== 'move-start' || !this.saves.replaced
  }

  private finish(done: boolean): void {
    if (done) this.dialog.close()
    else this.say('瀏覽器不允許儲存資料，沒有換成。進度和原來一樣。', true)
  }

  private say(text: string, wrong = false): void {
    el('move-status').textContent = text
    el('move-status').classList.toggle('wrong', wrong)
  }
}

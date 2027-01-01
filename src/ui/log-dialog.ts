import { CHARACTERS } from '../characters/index.ts'
import type { Spoken } from '../content/dialogue/index.ts'

const el = (id: string) => document.getElementById(id)!

/** 回看這一關說過的話。最新的在最下面，打開時停在那裡。 */
export class LogDialog {
  private readonly dialog = el('log') as HTMLDialogElement

  constructor() {
    el('log-close').addEventListener('click', () => this.dialog.close())
    // 遊戲本身會收走方向鍵，這裡自己捲
    this.dialog.addEventListener('keydown', (e) => {
      const way = ['ArrowDown', 'KeyS'].includes(e.code) ? 1 : ['ArrowUp', 'KeyW'].includes(e.code) ? -1 : 0
      if (!way) return
      e.preventDefault()
      el('log-lines').scrollTop += way * 60
    })
    this.dialog.addEventListener('click', (e) => { if (e.target === this.dialog) this.dialog.close() })
  }

  get open(): boolean {
    return this.dialog.open
  }

  show(spoken: readonly Spoken[]): void {
    const lines = el('log-lines')
    lines.replaceChildren(...spoken.map(({ speaker, text }) => {
      const p = document.createElement('p')
      if (speaker) {
        const who = document.createElement('b')
        who.textContent = CHARACTERS[speaker].name
        p.append(who)
      } else p.className = 'narration'
      const said = document.createElement('span')
      said.textContent = text
      p.append(said)
      return p
    }))
    this.dialog.showModal()
    lines.scrollTop = lines.scrollHeight
    // 停在字上，方向鍵才能直接捲
    lines.focus()
  }
}

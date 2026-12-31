/**
 * 請玩家加到主畫面的方式：
 * prompt 瀏覽器有自己的安裝視窗；iphone 只能教他按分享；menu 教他開瀏覽器選單；
 * line、meta 是內建瀏覽器，不能加到主畫面也不能離線，先請他換瀏覽器；none 不提。
 */
export type Invite = 'none' | 'prompt' | 'iphone' | 'menu' | 'line' | 'meta'

export interface Facts {
  /** 瀏覽器報的名字。只用來決定寫哪一種提示，猜錯只會少一個提示，不影響玩。 */
  agent: string
  /** 手機或平板。 */
  handheld: boolean
  /** 已經從主畫面打開。 */
  installed: boolean
  /** 瀏覽器說現在可以叫出安裝視窗。 */
  offered: boolean
}

export function inviteFor({ agent, handheld, installed, offered }: Facts): Invite {
  if (!handheld || installed) return 'none'
  if (/\bLine\/\d/.test(agent)) return 'line'
  if (/\bFB(AN|AV|_IAB|IOS)\b|\bInstagram\b|\bBarcelona\b/.test(agent)) return 'meta'
  if (offered) return 'prompt'
  // iPad 會說自己是 Macintosh，手指操作的 Mac 只有它
  if (/iPhone|iPad|iPod|Macintosh/.test(agent)) return 'iphone'
  // Android 的 Chrome 沒說可以裝，多半是已經裝過了
  return /Android.*Firefox/.test(agent) ? 'menu' : 'none'
}

/** Chrome 才有的事件，TypeScript 沒有收錄。 */
interface InstallPrompt extends Event { prompt(): Promise<unknown> }

/** 加到主畫面：現在該怎麼提，以及叫出瀏覽器的安裝視窗。 */
export class Install {
  /** 提法變了：瀏覽器剛說可以裝，或剛裝好。 */
  onChange: () => void = () => {}
  readonly installed = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || 'standalone' in navigator && !!navigator.standalone
  private readonly handheld: boolean
  private offer: InstallPrompt | null = null

  constructor(handheld: boolean) {
    this.handheld = handheld
    if (!handheld) return
    window.addEventListener('beforeinstallprompt', (e) => {
      // 不要瀏覽器自己跳出來打斷，等玩家按
      e.preventDefault()
      this.offer = e as InstallPrompt
      this.onChange()
    })
    window.addEventListener('appinstalled', () => { this.offer = null; this.onChange() })
    // 裝起來的人，請瀏覽器不要因為太久沒玩就清掉進度
    if (this.installed) void navigator.storage?.persist?.().catch(() => {})
  }

  get invite(): Invite {
    return inviteFor({ agent: navigator.userAgent, handheld: this.handheld, installed: this.installed, offered: !!this.offer })
  }

  /** iPhone 主畫面那一份的進度和瀏覽器是分開的，第一次打開會是空的。 */
  get apart(): boolean {
    return this.installed && /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent)
  }

  /** 叫出安裝視窗。同一個只能用一次，玩家不要就先不提了。 */
  async prompt(): Promise<void> {
    const { offer } = this
    this.offer = null
    await offer?.prompt().catch(() => {})
    this.onChange()
  }
}

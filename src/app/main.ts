import '../ui/style.css'
import { CHAPTERS } from '../content/story/index.ts'
import { browserStorage, Input, loadSettings, Pace, SLOW, startLoop, Viewport } from '../core/index.ts'
import { Install, Offline } from '../pwa/index.ts'
import { Stage } from '../render/index.ts'
import { SaveStore } from '../save/index.ts'
import { ActPanel, EndingScreen, GuideDialog, Hud, LogDialog, Menu, MoveDialog, PictureView, Sounds, SystemMenu, TitleScreen } from '../ui/index.ts'
import { Field } from './field.ts'
import { Game } from './game.ts'
import { Session } from './session.ts'

/** 手機一秒畫幾格，看畫面動得多不多。畫滿 60 格會很燙，變燙後系統會降速，反而更卡。 */
const PHONE_FPS = { full: 30, calm: 20, still: 4 }
/** 電腦走路時不限制，其他時候一樣不必畫那麼多。 */
const DESK_FPS = { full: Infinity, calm: 30, still: 4 }
/** 量格數時，一格最多算這麼久：電腦忽然去忙別的，不能當成遊戲跑不動。 */
const HITCH = 0.5

/** 建好所有零件、接上網頁事件、開始跑。遊戲怎麼進行看 game.ts。 */
function boot(): void {
  const params = new URLSearchParams(location.search)
  const storage = browserStorage()
  const viewport = new Viewport(document.getElementById('viewport')!)
  const input = new Input(viewport)
  const settings = loadSettings(storage, input.touch)
  // 開發用：?map=winter 跳過標題直接進入地圖，&auto=1 自動行走；?act=1-2 直接從那一關開始。這時不讀也不寫存檔。
  // ?dev=1 只打開跳章與自動行走，照常存檔
  const map = params.get('map')
  const act = params.get('act')
  const dev = !!map || !!act || params.has('dev')
  document.body.classList.toggle('dev', dev)

  const stage = new Stage(document.getElementById('game')!)
  stage.phone = viewport.phone
  const system = new SystemMenu(settings, storage)
  stage.apply(settings)
  const sounds = new Sounds()
  sounds.on = settings.sound === 'on'
  system.onChange = (s) => {
    stage.apply(s)
    sounds.on = s.sound === 'on'
  }

  const session = new Session()
  input.watch(stage.renderer.domElement)
  const panel = new ActPanel(input.stick)
  const saves = map || act ? null : new SaveStore(storage)
  const move = saves && new MoveDialog(saves)
  const title = new TitleScreen()
  const handheld = viewport.phone || matchMedia('(pointer: coarse)').matches
  const install = new Install(handheld)
  inviteHome(install, move)
  if (install.apart) title.newcomer = '在瀏覽器玩過的話，用「設定」裡的「搬移進度」帶過來。'
  const game = new Game({
    session, system, field: new Field(stage), input, hud: new Hud(), panel, picture: new PictureView(), menu: new Menu(session.progress), title, ending: new EndingScreen(), sounds,
    dev, saves, move, log: new LogDialog(),
  })
  stage.renderer.domElement.addEventListener('pointerdown', (e) => { const { x, y } = viewport.inside(e); game.click(x, y) })
  const pace = new Pace()
  let drawn = performance.now()
  system.onQuality = () => pace.stop()
  // 關閉分頁或手機切走 App 時補存一次位置；切走時收不到手指放開，回來才不會自己一直走
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      sounds.resume()
      pace.restart()
      // 手機在背景太久，畫面的記憶體會被收走；多半會自己還回來，還不回來只能重新載入
      setTimeout(() => { if (stage.lost) document.getElementById('lost')!.hidden = false }, 2500)
      return
    }
    input.release()
    panel.release()
    sounds.sleep()
    if (viewport.phone) game.rest()
    else game.save()
  })
  document.getElementById('lost')!.addEventListener('click', () => location.reload())
  stage.renderer.domElement.addEventListener('webglcontextrestored', () => { document.getElementById('lost')!.hidden = true })
  window.addEventListener('pagehide', () => game.save())

  if (map || act) {
    game.load(Math.max(0, CHAPTERS.findIndex((c) => (act ? c.acts?.some((a) => a.id === act) : c.mapId === map))), act ?? undefined)
    if (params.get('auto') === '1') game.setAuto(true)
  } else game.showTitle()
  if (import.meta.env.PROD) {
    const offline = new Offline(() => game.atTitle)
    offline.onReady = () => { document.getElementById('title-offline')!.hidden = !handheld }
    game.onTitle = () => void offline.renew()
    void offline.start()
  }
  if (import.meta.env.DEV) Object.assign(window, { game })
  startLoop((dt) => game.update(dt), (alpha, dt) => {
    document.body.classList.toggle('touch', input.touch)
    game.render(alpha, dt)
    // dt 最多只算 0.1 秒，很慢的電腦要看真的過了多久
    const now = performance.now()
    const spent = Math.min((now - drawn) / 1000, HITCH)
    drawn = now
    const speed = game.pace
    if (viewport.phone) {
      if (pace.tick(spent, speed === 'full' && game.steady ? SLOW.full : null)) system.easeQuality()
    } else if (pace.tick(spent, speed === 'still' || !game.steady ? null : SLOW[speed]) && system.ease(devicePixelRatio)) {
      if (!game.atTitle) game.hud.toast('這台電腦跑得吃力，畫質先調低了')
    }
  }, () => (viewport.phone ? PHONE_FPS : DESK_FPS)[game.pace])
}

/** 標題與結束畫面角落的「加到主畫面」；在 LINE、Facebook 裡是「換瀏覽器開啟」。 */
function inviteHome(install: Install, move: MoveDialog | null): void {
  const guide = new GuideDialog()
  guide.onMove = move && (() => move.show())
  const buttons = ['title-invite', 'ending-invite'].map((id) => document.getElementById(id)!)
  const press = () => {
    const { invite } = install
    if (invite === 'prompt') void install.prompt()
    else if (invite !== 'none') guide.show(invite)
  }
  install.onChange = () => {
    const { invite } = install
    for (const b of buttons) {
      b.hidden = invite === 'none'
      b.textContent = invite === 'line' || invite === 'meta' ? '換瀏覽器開啟' : '加到主畫面'
    }
  }
  for (const b of buttons) b.addEventListener('click', press)
  install.onChange()
}

try {
  boot()
} catch (error) {
  console.error(error)
  document.getElementById('error')!.hidden = false
}

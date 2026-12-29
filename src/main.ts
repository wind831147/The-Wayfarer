import './style.css'
import { CHAPTERS } from './content/story.ts'
import { Input } from './core/input.ts'
import { startLoop } from './core/loop.ts'
import { loadSettings } from './core/settings.ts'
import { browserStorage } from './core/storage.ts'
import { Game } from './game/game.ts'
import { Hud } from './game/hud.ts'
import { SaveStore } from './game/save.ts'
import { SystemMenu } from './game/system-menu.ts'
import { Stage } from './render/stage.ts'

function boot(): void {
  const params = new URLSearchParams(location.search)
  const storage = browserStorage()
  const settings = loadSettings(storage, matchMedia('(pointer: coarse)').matches)
  // 開發用：?map=winter 跳過標題直接進入地圖，&auto=1 自動行走；這時不讀也不寫存檔
  const map = params.get('map')
  const saves = map ? null : new SaveStore(storage)
  const game = new Game(new Stage(document.getElementById('game')!), new Input(), new Hud(), new SystemMenu(settings, storage), saves)
  if (map) {
    game.load(Math.max(0, CHAPTERS.findIndex((c) => c.mapId === map)))
    if (params.get('auto') === '1') game.setAuto(true)
  } else game.showTitle()
  if (import.meta.env.DEV) Object.assign(window, { game })
  startLoop((dt) => game.update(dt), (alpha, dt) => game.render(alpha, dt))
}

try {
  boot()
} catch (error) {
  console.error(error)
  document.getElementById('error')!.hidden = false
}

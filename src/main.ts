import './style.css'
import { CHAPTERS } from './content/story.ts'
import { Input } from './core/input.ts'
import { startLoop } from './core/loop.ts'
import { Game } from './game/game.ts'
import { Hud } from './game/hud.ts'
import { Stage } from './render/stage.ts'

function boot(): void {
  const params = new URLSearchParams(location.search)
  const game = new Game(new Stage(document.getElementById('game')!), new Input(), new Hud())
  // 開發用：?map=winter 直接進入指定地圖，&auto=1 自動行走
  game.load(Math.max(0, CHAPTERS.findIndex((c) => c.mapId === params.get('map'))))
  if (params.get('auto') === '1') game.setAuto(true)
  if (import.meta.env.DEV) Object.assign(window, { game })
  startLoop((dt) => game.update(dt), (alpha, dt) => game.render(alpha, dt))
}

try {
  boot()
} catch (error) {
  console.error(error)
  document.getElementById('error')!.hidden = false
}

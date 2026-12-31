import { Battle, BattleScene, type Command, matchBattle } from '../../battle/index.ts'
import { CHARACTERS, MATCHES } from '../../characters/index.ts'
import type { ActPanel } from '../../ui/index.ts'
import type { Director, Mode } from './mode.ts'

/** 走著走著就地開打的比武：不換場景、沒有經驗與戰利品，輸贏都往下走。 */
export class DuelMode implements Mode {
  readonly allows = ['system'] as const
  private readonly game: Director
  private readonly panel: ActPanel
  private foe = ''
  private scene!: BattleScene
  private done!: (won: boolean) => void

  constructor(game: Director, panel: ActPanel) {
    this.game = game
    this.panel = panel
  }

  begin(foe: string, match: string | undefined, done: (won: boolean) => void): void {
    const { game } = this
    const run = game.session.run!
    const scene = new BattleScene(match ? matchBattle(CHARACTERS[run.hero.who], CHARACTERS[foe], MATCHES[match]) : new Battle(CHARACTERS[run.hero.who], CHARACTERS[foe]))
    scene.onShout = (text) => run.float(foe, text)
    scene.onPopup = (popup) => {
      game.sound(popup.side === 'hero' ? 'bump' : 'knock')
      const { x, y } = game.field.aboveActor(popup.side === 'hero' ? run.hero.who : foe)
      game.hud.popup(popup, x, y)
    }
    scene.onMove = (skill, name) => {
      this.panel.ink.name(name)
      game.sound(skill === 'renew' ? 'breath' : 'swish')
      if (skill === 'renew') this.panel.ink.gather(game.field.bodyOf(run.hero.who))
    }
    scene.onStrike = ({ by, big, guarded }) => {
      this.panel.ink.slash(game.field.bodyOf(by === 'hero' ? foe : run.hero.who), by === 'hero' ? 'left' : 'right', big && !guarded)
      game.field.jolt(guarded ? 0.08 : big ? 0.55 : 0.16)
      if (big && !guarded) game.sound('snap')
    }
    scene.onSnap = () => {
      run.hero.look = 'yuBare'
      run.float(run.hero.who, '啪！', true)
      game.sound('snap')
      game.field.jolt(0.4)
    }
    this.foe = foe
    this.scene = scene
    this.done = done
  }

  update(dt: number): void {
    this.game.session.run!.chat(dt)
    this.scene.update(dt, false)
    if (this.scene.finished) this.done(this.scene.battle.result === 'win')
  }

  choose(choice: Command): void {
    this.scene.command(choice)
  }

  place(): void {
    this.game.field.placeDuel(this.game.session.run!, this.foe, this.scene)
    this.game.field.closeUp(this.scene.grand ? (this.scene.naming ? 1.7 : 1) : 0)
  }

  draw(): void {
    const { field, session } = this.game
    this.panel.drawDuel(session.run!, this.scene, this.foe, (who) => field.aboveActor(who))
    field.keepWithin(this.panel.boutRoom)
  }

  exit(): void {
    this.panel.draw(null)
    this.panel.ink.clear()
    this.game.field.endDuel()
    this.game.field.keepWithin(null)
  }

  interact(): void {
    const choice = this.panel.confirm()
    if (choice) this.choose(choice)
  }

  moveCursor(step: number, vertical = false): void {
    this.panel.moveChoice(step, vertical)
  }

  /** 招式頁攤開時是返回；沒攤開就讓給系統選單。 */
  cancel(): boolean {
    return this.panel.closePage()
  }
}

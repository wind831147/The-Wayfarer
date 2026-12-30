import { Battle, BattleScene } from '../../battle/index.ts'
import { CHARACTERS } from '../../characters/index.ts'
import type { EnemyPlacement } from '../../content/story/index.ts'
import { EQUIPMENT, lootName } from '../../items/index.ts'
import { SKILLS } from '../../skills/index.ts'
import { HERO } from '../session.ts'
import type { Director, Mode } from './mode.ts'

/** 一場戰鬥，以及打完怎麼結算。勝負規則在 battle 模組，這裡只負責接起來。 */
export class BattleMode implements Mode {
  readonly allows = ['auto'] as const
  private readonly game: Director
  private enemy!: EnemyPlacement
  private scene!: BattleScene

  constructor(game: Director) {
    this.game = game
  }

  begin(enemy: EnemyPlacement): void {
    const { game } = this
    const { session, field, hud } = game
    const scene = new BattleScene(new Battle(HERO, CHARACTERS[enemy.character], Math.random, session.heroState))
    scene.onPopup = (popup) => {
      const { x, y } = field.aboveFighter(popup.side, 0.35)
      hud.popup(popup, x, y)
    }
    hud.onCommand = (c) => { if (!game.busy) scene.command(c) }
    this.enemy = enemy
    this.scene = scene
    field.enterBattle(enemy)
  }

  update(dt: number): void {
    this.scene.update(dt, this.game.auto)
    if (this.scene.finished) this.finish()
  }

  /** 黑幕後回到走路，在全黑時結算。戰勝劇情也在這時開始，亮起來就看得到。 */
  private finish(): void {
    const { game, enemy } = this
    const { result, hero: { hp } } = this.scene.battle
    game.cutToWalk(() => {
      game.hud.toast(...(result === 'win' ? this.won(hp) : result === 'fled' ? this.fled(hp) : this.lost()))
      if (result === 'win') game.play({ on: 'win', enemy: enemy.id })
    })
  }

  private won(hp: number): string[] {
    const { enemy, game: { session, field } } = this
    const { exp, loot, levels, learned, opened } = session.win(enemy, hp)
    field.removeEnemy(enemy.id)
    return [
      `擊退了${CHARACTERS[enemy.character].name}　經驗 +${exp}`,
      ...loot.map((id) => `獲得「${lootName(id)}」${id in EQUIPMENT ? '，可在背包換上' : ''}`),
      ...(levels ? [`升到 ${session.progress.level} 級！體力全滿`] : []),
      ...learned.map((id) => `學會了「${SKILLS[id].name}」：${SKILLS[id].description}`),
      ...(opened ? ['光柱亮了起來'] : []),
    ]
  }

  private fled(hp: number): string[] {
    this.game.field.resetEnemy(this.enemy)
    this.game.session.flee(this.enemy, hp)
    return ['總算逃掉了']
  }

  private lost(): string[] {
    const { enemy, game } = this
    game.field.resetEnemy(enemy)
    game.session.lose(enemy)
    const messages = ['醒來時，已經回到了休息的地方']
    // 自動行走打輸頭目就停手，不要無限重試
    if (game.auto && enemy === game.session.guard) {
      game.setAuto(false)
      messages.push('先練練功或換上更好的裝備吧')
    }
    return messages
  }

  place(): void {
    this.game.field.placeFight(this.scene)
  }

  draw(): void {
    const { hud, field, auto } = this.game
    hud.setBattle(this.scene, field.aboveFighter('enemy', 0.95), auto)
  }

  exit(): void {
    this.game.hud.setBattle(null)
    this.game.field.leaveBattle()
  }

  interact(): void {
    this.game.hud.confirm()
  }

  moveCursor(step: number): void {
    this.game.hud.moveCommand(this.scene, step)
  }

  cancel(): void {
    this.game.hud.closeItems()
  }
}

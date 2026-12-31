import { Dialogue, TEXT_SPEED } from '../../content/dialogue/index.ts'
import type { StoryBeat } from '../../content/story/index.ts'
import type { Director, Mode } from './mode.ts'

/** 播一段對話，播完接著做指定的事。 */
export class DialogueMode implements Mode {
  // 不能換章：正在播的劇情與它後面接的事會一起丟掉
  readonly allows = ['auto', 'save', 'system'] as const
  private readonly game: Director
  private playing!: Dialogue
  private then?: () => void

  constructor(game: Director) {
    this.game = game
  }

  begin(beat: StoryBeat, then?: () => void): void {
    this.playing = new Dialogue(beat)
    this.then = then
  }

  get talking(): string | null {
    return this.playing.complete ? null : this.playing.line.speaker
  }

  update(dt: number): void {
    const { game, playing, then } = this
    playing.update(dt, game.auto, TEXT_SPEED[game.settings.text])
    if (!playing.done) return
    game.session.story.finish(playing.beat)
    game.walk()
    then?.()
    // then 若開了黑幕，這次會略過，等換好場面再存
    game.save()
  }

  draw(): void {
    this.game.hud.setDialogue(this.playing)
  }

  exit(): void {
    this.game.hud.setDialogue(null)
  }

  interact(): void {
    this.playing.advance()
  }

  click(): void {
    this.playing.advance()
  }
}

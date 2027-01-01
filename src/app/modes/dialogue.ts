import { Dialogue, TEXT_SPEED } from '../../content/dialogue/index.ts'
import type { Passage } from '../../content/acts/index.ts'
import type { Director, Mode } from './mode.ts'

/** 播一段對話，播完做指定的事。 */
export class DialogueMode implements Mode {
  // 不能換章：正在播的劇情與它後面接的事會一起丟掉
  readonly allows = ['auto', 'save', 'system'] as const
  private readonly game: Director
  private playing!: Dialogue
  private done!: () => void
  private noted = -1

  constructor(game: Director) {
    this.game = game
  }

  begin(passage: Passage, done: () => void): void {
    this.playing = new Dialogue(passage)
    this.done = done
    this.noted = -1
  }

  get talking(): string | null {
    return this.playing.complete ? null : this.playing.line.speaker
  }

  update(dt: number): void {
    const { game, playing } = this
    if (this.noted !== playing.index && !playing.done) {
      this.noted = playing.index
      game.heard(playing.line.speaker, playing.line.text)
    }
    playing.update(dt, game.auto, TEXT_SPEED[game.settings.text])
    if (playing.done) this.done()
  }

  draw(): void {
    this.game.hud.setDialogue(this.playing)
    this.game.field.keepWithin({ top: 0, bottom: this.game.hud.dialogueTop })
  }

  exit(): void {
    this.game.hud.setDialogue(null)
    this.game.field.keepWithin(null)
  }

  interact(): void {
    this.playing.advance()
  }

  click(): void {
    this.playing.advance()
  }
}

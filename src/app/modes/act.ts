import type { Input } from '../../core/index.ts'
import type { Director, Mode } from './mode.ts'

/** 照關卡走：把輸入交給 ActRun，畫出它現在的樣子，它要求換場面時就換。 */
export class ActMode implements Mode {
  readonly allows = ['save', 'system', 'travel'] as const
  private readonly game: Director
  private readonly input: Input

  constructor(game: Director, input: Input) {
    this.game = game
    this.input = input
  }

  update(dt: number): void {
    const { game, input } = this
    const run = game.session.run!
    run.update(dt, { dir: input.direction(), run: input.running })
    if (run.request?.ask === 'say') game.say(run.request.passage, () => run.resume())
    else if (run.request?.ask === 'next') game.nextAct()
  }

  draw(): void {
    this.game.hud.setAct(this.game.session.run)
  }

  exit(): void {
    this.game.hud.setAct(null)
  }

  click(x: number, y: number): void {
    const hit = this.game.field.pick(x, y)
    if (hit) this.game.session.run!.goTo(hit.at)
  }
}

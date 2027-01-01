import type { Input } from '../../core/index.ts'
import type { ActPanel, Choice } from '../../ui/index.ts'
import type { Director, Mode } from './mode.ts'

/** 按下滑鼠不到這麼久就放開，算點一下：走到那裡。更久是按著走。 */
const TAP = 0.2
/** 手指比滑鼠慢一點；手機上按著不走，所以放寬也不會混淆。 */
const FINGER_TAP = 0.35
/** 對話剛結束時多點的那幾下，不當作要走過去。 */
const SETTLE = 0.4

/** 照關卡走：把輸入交給 ActRun，畫出它現在的樣子，它要求換場面時就換。 */
export class ActMode implements Mode {
  readonly allows = ['save', 'system', 'travel', 'picture'] as const
  private readonly game: Director
  private readonly input: Input
  private readonly panel: ActPanel
  private pressed = false
  private picked: number | null = null
  /** 上次存檔時，這一關中途記下的旗標。 */
  private kept: object | null = null
  private choice: 'attack' | 'defend' | null = null
  /** 在地上按住滑鼠多久了；沒按是 null。從別的場面按過來的不算。 */
  private dragged: number | null = null
  private pointer = { x: 0, y: 0 }
  /** 離開這個場面之後，回來還要多久才收「點一下」。 */
  private settling = 0
  private ignored = false
  /** 記過的浮字。 */
  private readonly noted = new WeakSet<object>()

  constructor(game: Director, input: Input, panel: ActPanel) {
    this.game = game
    this.input = input
    this.panel = panel
  }

  press(): void {
    this.pressed = true
  }

  choose(choice: Choice): void {
    // 原地對練只有這兩種
    if (choice === 'attack' || choice === 'defend') this.choice = choice
  }

  update(dt: number): void {
    const { game, input, panel, pressed, choice, picked } = this
    const run = game.session.run!
    this.pressed = false
    this.picked = null
    this.choice = null
    this.settling = Math.max(0, this.settling - dt)
    run.update(dt, {
      dir: input.direction() ?? this.drag(dt), run: input.running || panel.running,
      press: pressed, hold: panel.holding || input.holding('KeyE', 'Space', 'Enter'), choice, pick: picked,
    })
    // 同一刻拿到的寫在同一句，後一句才不會蓋掉前一句
    if (run.gained.length) game.gain(...run.gained.splice(0))
    for (const f of run.floats) {
      // 大字是數數，不是說話
      if (f.big || this.noted.has(f)) continue
      this.noted.add(f)
      game.heard(f.who, f.text)
    }
    for (const id of run.sounds.splice(0)) game.sound(id)
    if (run.kept !== this.kept) {
      this.kept = run.kept
      if (run.kept) game.save()
    }
    const { request } = run
    if (request?.ask === 'say') game.say(request.passage, () => run.resume())
    else if (request?.ask === 'picture') game.show(request.picture, () => run.resume())
    else if (request?.ask === 'duel') game.duel(request.foe, request.match, (won) => run.settle(won))
    else if (request?.ask === 'next') game.nextAct()
  }

  /** 按著滑鼠就往那個方向走；很快放開則是點一下。手機往哪裡走由搖桿決定，這裡只看是不是點一下。 */
  private drag(dt: number): { x: number; z: number } | null {
    if (this.dragged === null) return null
    const { input, game } = this
    if (input.pointer) {
      this.dragged += dt
      this.pointer = input.pointer
      return input.stick ? null : game.field.heading(this.pointer.x, this.pointer.y)
    }
    const tapped = input.stick ? this.dragged < FINGER_TAP && !input.strayed : this.dragged < TAP
    const hit = tapped && !this.ignored && game.field.pick(this.pointer.x, this.pointer.y)
    if (hit) game.session.run!.tap(hit.at[0] + 0.5, hit.at[1] + 0.5)
    this.dragged = null
    return null
  }

  draw(): void {
    const { session: { run }, field } = this.game
    this.panel.draw(run, (who) => field.aboveActor(who))
    field.keepWithin(run?.drill ? this.panel.boutRoom : null)
  }

  exit(): void {
    this.pressed = false
    this.picked = null
    this.choice = this.dragged = null
    this.settling = SETTLE
    this.panel.draw(null)
  }

  interact(): void {
    const { run } = this.game.session
    if (run?.choosing) this.picked = this.panel.option
    else if (run?.drill) {
      const choice = this.panel.confirm()
      if (choice) this.choose(choice)
    }
    else this.pressed = true
  }

  pick(i: number): void {
    this.picked = i
  }

  moveCursor(step: number): void {
    const { run } = this.game.session
    if (run?.choosing) this.panel.moveOption(step)
    else if (run?.drill) this.panel.moveChoice(step)
  }

  click(x: number, y: number): void {
    // 手指碰到搖桿就先站住：正走去點過的地方時，燈舉起來了要停得下來。劇情安排他走的路不能停，停了就接不下去
    if (this.input.stick?.base && this.game.session.run!.free) this.game.session.walker.stop()
    this.dragged = 0
    this.ignored = this.settling > 0
    this.pointer = { x, y }
  }
}

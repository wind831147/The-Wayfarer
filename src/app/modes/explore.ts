import { CHARACTERS } from '../../characters/index.ts'
import { cellBeside, CHAPTERS, type EnemyPlacement, enemyTouched, npcInRange, type NpcPlacement } from '../../content/story/index.ts'
import type { Input } from '../../core/index.ts'
import { HERO } from '../session.ts'
import type { Director, Mode } from './mode.ts'

/** 等章節標題淡出後才播開場對話。 */
const ENTER_DELAY = 3
/** 逃離敵人後要走出這個距離，才會再次開戰。 */
const ESCAPE_DISTANCE = 2.2

/** 走路：景點、碰到敵人、找人說話、走到出口。 */
export class ExploreMode implements Mode {
  readonly allows = ['auto', 'save', 'system', 'bag', 'travel'] as const
  private readonly game: Director
  private readonly input: Input
  private enterDelay = 0
  /** 身旁可以說話的人。切到對話時不清掉，播完才能馬上顯示提示。 */
  private nearby: NpcPlacement | null = null
  /** 點擊 NPC 後走過去，抵達時自動開口。 */
  private pendingTalk: NpcPlacement | null = null
  private exitHinted = false

  constructor(game: Director, input: Input) {
    this.game = game
    this.input = input
  }

  /** 進入新的一章。 */
  reset(): void {
    this.nearby = this.pendingTalk = null
    this.exitHinted = false
    this.enterDelay = ENTER_DELAY
    this.showGoal()
  }

  /** 停下腳步，也不再去找人說話。 */
  halt(): void {
    this.pendingTalk = null
    this.game.session.walker.stop()
  }

  /** 更新出口光柱與目標文字。 */
  showGoal(): void {
    const { session: { guard, tour }, field, hud } = this.game
    field.setPortal(!guard)
    hud.setProgress(tour.visited.size, tour.total, guard && CHARACTERS[guard.character].name)
  }

  /** 檢查順序就是優先順序：進場劇情 → 移動 → 景點 → 敵人 → 說話 → 出口，前面觸發了後面就不做。 */
  update(dt: number): void {
    const { game, input } = this
    const { session, field, hud } = game
    const { walker, tour, progress } = session
    if (this.enterDelay > 0) {
      this.enterDelay -= dt
      if (this.enterDelay <= 0 && game.play({ on: 'enter' })) return
    }
    const dir = input.direction()
    if (dir && game.auto) game.setAuto(false)
    if (dir) this.pendingTalk = null
    if (game.auto && !walker.following) walker.goTo(session.autoTarget())
    walker.update(dt, dir, input.running || game.auto ? HERO.move.run : HERO.move.walk)

    const reached = tour.visit(walker.x, walker.z)
    if (reached) {
      field.markVisited(walker.map.recipe.waypoints.indexOf(reached))
      this.showGoal()
      hud.toast(reached.name, ...(progress.rest() ? ['稍作休息，體力恢復了'] : []))
      game.save()
      if (game.play({ on: 'waypoint', name: reached.name })) return
    } else if (tour.atRest(walker.x, walker.z) && progress.rest()) hud.toast('稍作休息，體力恢復了')

    if (session.escaped) {
      const [x, z] = session.escaped.at
      if (Math.hypot(x + 0.5 - walker.x, z + 0.5 - walker.z) > ESCAPE_DISTANCE) session.escaped = null
    }
    const foe = enemyTouched(walker, session.enemies.filter((e) => e !== session.escaped))
    if (foe) {
      if (!game.play({ on: 'battle', enemy: foe.id }, () => this.engage(foe))) this.engage(foe)
      return
    }

    this.nearby = npcInRange(walker, session.chapter.npcs)
    if (this.pendingTalk && !walker.following) {
      const target = this.pendingTalk
      this.pendingTalk = null
      if (this.nearby === target && game.play({ on: 'talk', npc: target.character })) return
    }

    if (!tour.atExit(walker.x, walker.z)) this.exitHinted = false
    else if (session.guard) {
      if (!this.exitHinted) hud.toast(`${CHARACTERS[session.guard.character].name}還在，光柱沒有反應`)
      this.exitHinted = true
    } else if (!game.play({ on: 'exit' }, () => this.leave())) this.leave()
  }

  private engage(foe: EnemyPlacement): void {
    this.halt()
    this.nearby = null
    this.game.fight(foe)
  }

  /** 走進出口：前往下一章，最後一章之後回到第一章。 */
  private leave(): void {
    const { game } = this
    const next = game.session.index + 1
    if (next === CHAPTERS.length) {
      game.setAuto(false)
      game.hud.toast('四季走完，春天又要來了')
    }
    game.travel(next % CHAPTERS.length)
  }

  /** 把互動提示放在 NPC 頭上。 */
  draw(): void {
    const { field, hud, busy } = this.game
    const npc = busy ? null : this.nearby
    hud.setPrompt(npc && { name: CHARACTERS[npc.character].name, ...field.aboveNpc(npc.character, 0.35) })
  }

  exit(): void {
    this.pendingTalk = null
    this.game.hud.setPrompt(null)
  }

  interact(): void {
    if (this.nearby) this.game.play({ on: 'talk', npc: this.nearby.character })
  }

  click(x: number, y: number): void {
    const { game } = this
    const hit = game.field.pick(x, y)
    if (!hit) return
    if (game.auto) game.setAuto(false)
    this.pendingTalk = null
    const { walker, chapter } = game.session
    const npc = chapter.npcs.find((n) => n.character === hit.npc)
    if (npc) {
      const beside = npcInRange(walker, [npc]) ? walker.cell : cellBeside(walker, npc)
      if (beside && walker.goTo(beside)) this.pendingTalk = npc
    } else if (!walker.goTo(hit.at)) game.hud.toast('那裡過不去')
  }
}

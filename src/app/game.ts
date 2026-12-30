import { Battle, BattleScene, type Command, type Popup } from '../battle/index.ts'
import { CHARACTERS } from '../characters/index.ts'
import { Dialogue, TEXT_SPEED } from '../content/dialogue/index.ts'
import { cellBeside, CHAPTERS, type EnemyPlacement, enemyTouched, npcInRange, type NpcPlacement, type StoryTrigger } from '../content/story/index.ts'
import type { Input } from '../core/index.ts'
import { EQUIPMENT, lootName } from '../items/index.ts'
import type { SaveData, SaveStore } from '../save/index.ts'
import { SKILLS } from '../skills/index.ts'
import type { Hud, Menu, SystemMenu, TitleScreen } from '../ui/index.ts'
import type { Field } from './field.ts'
import { HERO, type Session } from './session.ts'

/** 等章節標題淡出後才播開場對話。 */
const ENTER_DELAY = 3

/** 組成遊戲的零件，由 main.ts 建好傳入。 */
export interface Parts {
  session: Session
  field: Field
  hud: Hud
  input: Input
  menu: Menu
  system: SystemMenu
  title: TitleScreen
  /** null 代表不存檔（開發用網址）。 */
  saves: SaveStore | null
}

export class Game {
  readonly session: Session
  readonly field: Field
  auto = false
  dialogue: Dialogue | null = null
  private afterDialogue: (() => void) | null = null
  /** 點擊 NPC 後走過去，抵達時自動開口。 */
  private pendingTalk: NpcPlacement | null = null
  private nearby: NpcPlacement | null = null
  private enterDelay = 0
  fight: { scene: BattleScene; enemy: EnemyPlacement } | null = null
  private exitHinted = false
  private readonly menu: Menu
  private readonly input: Input
  private readonly hud: Hud
  private busy = false

  /** 停在標題畫面時，背後的世界照常繪製，但不接受操作。 */
  private atTitle = false
  private readonly title: TitleScreen
  private readonly system: SystemMenu
  private readonly saves: SaveStore | null
  private saveFailed = false

  constructor({ session, field, hud, input, menu, system, title, saves }: Parts) {
    this.session = session
    this.field = field
    this.hud = hud
    this.input = input
    this.menu = menu
    this.system = system
    this.title = title
    this.saves = saves
    system.onTitle = () => void this.toTitle()
    menu.onClose = () => this.save()
    title.onSettings = () => system.show(true)
    title.onContinue = () => void this.begin(true)
    title.onNew = () => void this.begin(false)
    hud.onSystem = () => this.openSystem()
    input.onPress('KeyP', () => this.setAuto(!this.auto))
    for (const code of ['KeyE', 'Space', 'Enter']) input.onPress(code, () => this.interact())
    const move = (codes: string[], step: number) => {
      for (const code of codes) input.onPress(code, () => { if (this.fight) hud.moveCommand(this.fight.scene, step) })
    }
    move(['KeyA', 'ArrowLeft', 'KeyW', 'ArrowUp'], -1)
    move(['KeyD', 'ArrowRight', 'KeyS', 'ArrowDown'], 1)
    for (const code of ['KeyI', 'KeyB']) input.onPress(code, () => this.toggleMenu())
    input.onPress('Escape', (e) => {
      if (this.fight) hud.closeItems()
      else if (!this.paused) {
        // 否則瀏覽器會用同一次按鍵把剛打開的視窗關掉
        e.preventDefault()
        this.openSystem()
      }
    })
    hud.onMenu = () => this.toggleMenu()
    hud.onInteract = () => this.interact()
    hud.onCommand = (c) => this.command(c)
    CHAPTERS.forEach((_, i) => input.onPress(`Digit${i + 1}`, () => void this.travel(i)))
    hud.onAuto = () => this.setAuto(!this.auto)
    hud.onChapter = (i) => void this.travel(i)
  }

  setAuto(on: boolean): void {
    if (this.paused) return
    this.auto = on
    this.pendingTalk = null
    this.session.walker.stop()
    this.hud.setAuto(on)
  }

  /** 視窗或標題畫面開著，世界暫停。 */
  private get paused(): boolean {
    return this.atTitle || this.menu.open || this.system.open
  }

  private openSystem(): void {
    if (!this.paused && !this.busy && !this.fight) this.system.show(false)
  }

  /** 進入標題畫面，背景是存檔所在的章節。 */
  showTitle(): void {
    const save = this.saves?.load() ?? { status: 'empty' as const }
    this.restore(save.status === 'ok' ? save.data : null)
    this.setAuto(false)
    this.atTitle = true
    this.hud.toast()
    this.title.show(save)
  }

  private async toTitle(): Promise<void> {
    this.save()
    await this.cut(() => this.showTitle())
  }

  private async begin(resume: boolean): Promise<void> {
    if (this.busy) return
    await this.cut(() => {
      this.atTitle = false
      this.title.hide()
      if (!resume) this.restore(null)
      this.hud.showChapter(this.session.chapter)
    })
  }

  /** 自動存檔。戰鬥與轉場途中不存，重開會回到開戰前。 */
  save(): void {
    if (!this.saves || this.atTitle || this.busy || this.fight) return
    if (this.saves.write(this.session.snapshot())) this.saveFailed = false
    else if (!this.saveFailed) {
      this.saveFailed = true
      this.hud.toast('無法存檔：瀏覽器不允許儲存資料，關閉後進度會消失')
    }
  }

  private restore(data: SaveData | null): void {
    this.session.restore(data)
    this.stageChapter()
  }

  load(index: number): void {
    this.session.enter(index)
    this.stageChapter()
  }

  /** 依 session 目前的章節搭好整個場面。 */
  private stageChapter(): void {
    this.field.load(this.session)
    this.dialogue = this.afterDialogue = this.pendingTalk = this.nearby = null
    this.exitHinted = false
    this.enterDelay = ENTER_DELAY
    this.hud.setDialogue(null)
    this.settle()
    this.hud.showChapter(this.session.chapter)
    this.refreshGoal()
  }

  /** 場面換好後，人物與鏡頭馬上就位。 */
  private settle(): void {
    this.place(1)
    this.field.snap()
  }

  private refreshGoal(): void {
    const { guard, tour } = this.session
    this.field.setPortal(!guard)
    this.hud.setProgress(tour.visited.size, tour.total, guard && CHARACTERS[guard.character].name)
  }

  /** 淡出 → 換地圖 → 淡入。 */
  async travel(index: number): Promise<void> {
    if (this.fight || this.paused) return
    await this.cut(() => this.load(index))
  }

  /** 在黑幕後切換畫面；期間不接受操作。 */
  private async cut(change: () => void): Promise<void> {
    if (this.busy) return
    this.busy = true
    await this.hud.fade(true)
    change()
    this.busy = false
    this.save()
    await this.hud.fade(false)
  }

  private startBattle(enemy: EnemyPlacement): void {
    this.session.walker.stop()
    this.pendingTalk = this.nearby = null
    void this.cut(() => {
      const scene = new BattleScene(new Battle(HERO, CHARACTERS[enemy.character], Math.random, this.session.heroState))
      scene.onPopup = (p) => this.popup(p)
      this.fight = { scene, enemy }
      this.field.enterBattle(enemy)
      this.settle()
    })
  }

  private endBattle(): void {
    const { session } = this
    const { scene, enemy } = this.fight!
    const { result, hero: { hp } } = scene.battle
    const foe = CHARACTERS[enemy.character]
    void this.cut(() => {
      this.fight = null
      this.hud.setBattle(null)
      this.field.leaveBattle()
      const messages: string[] = []
      if (result === 'win') {
        const { exp, loot, levels, learned, opened } = session.win(enemy, hp)
        messages.push(`擊退了${foe.name}　經驗 +${exp}`)
        for (const id of loot) messages.push(`獲得「${lootName(id)}」${id in EQUIPMENT ? '，可在背包換上' : ''}`)
        if (levels) messages.push(`升到 ${session.progress.level} 級！體力全滿`)
        for (const id of learned) messages.push(`學會了「${SKILLS[id].name}」：${SKILLS[id].description}`)
        if (opened) messages.push('光柱亮了起來')
        this.field.removeEnemy(enemy.id)
      } else {
        this.field.resetEnemy(enemy)
        if (result === 'fled') {
          session.flee(enemy, hp)
          messages.push('總算逃掉了')
        } else {
          session.lose(enemy)
          messages.push('醒來時，已經回到了休息的地方')
          // 自動行走打輸頭目就停手，不要無限重試
          if (this.auto && enemy === session.guard) {
            this.setAuto(false)
            messages.push('先練練功或換上更好的裝備吧')
          }
        }
      }
      this.settle()
      this.refreshGoal()
      this.hud.toast(...messages)
      if (result === 'win') this.play({ on: 'win', enemy: enemy.id })
    })
  }

  private command(c: Command): void {
    if (!this.busy) this.fight?.scene.command(c)
  }

  private popup(p: Popup): void {
    const { x, y } = this.field.aboveFighter(p.side, 0.35)
    this.hud.popup(p, x, y)
  }

  update(dt: number): void {
    if (this.busy || this.dialogue || this.fight || this.paused) {
      this.session.walker.hold()
      if (this.busy || this.paused) return
      if (this.fight) {
        this.fight.scene.update(dt, this.auto)
        if (this.fight.scene.finished) this.endBattle()
      } else this.updateDialogue(dt)
      return
    }
    const { session } = this
    const { walker, tour } = session
    if (this.enterDelay > 0) {
      this.enterDelay -= dt
      if (this.enterDelay <= 0 && this.play({ on: 'enter' })) return
    }
    const dir = this.input.direction()
    if (dir && this.auto) this.setAuto(false)
    if (dir) this.pendingTalk = null
    if (this.auto && !walker.following) walker.goTo(this.session.autoTarget())
    walker.update(dt, dir, this.input.running || this.auto ? HERO.move.run : HERO.move.walk)

    const reached = tour.visit(walker.x, walker.z)
    if (reached) {
      this.field.markVisited(walker.map.recipe.waypoints.indexOf(reached))
      this.refreshGoal()
      this.hud.toast(reached.name, ...(this.session.progress.rest() ? ['稍作休息，體力恢復了'] : []))
      this.save()
      if (this.play({ on: 'waypoint', name: reached.name })) return
    } else if (tour.atRest(walker.x, walker.z) && this.session.progress.rest()) this.hud.toast('稍作休息，體力恢復了')
    if (this.session.escaped) {
      const [x, z] = this.session.escaped.at
      if (Math.hypot(x + 0.5 - walker.x, z + 0.5 - walker.z) > 2.2) this.session.escaped = null
    }
    const foe = enemyTouched(walker, this.session.enemies.filter((e) => e !== this.session.escaped))
    if (foe) {
      if (!this.play({ on: 'battle', enemy: foe.id }, () => this.startBattle(foe))) this.startBattle(foe)
      return
    }
    this.nearby = npcInRange(walker, this.session.chapter.npcs)
    if (this.pendingTalk && !walker.following) {
      const target = this.pendingTalk
      this.pendingTalk = null
      if (this.nearby === target && this.play({ on: 'talk', npc: target.character })) return
    }
    if (!tour.atExit(walker.x, walker.z)) {
      this.exitHinted = false
      return
    }
    if (this.session.guard) {
      if (!this.exitHinted) this.hud.toast(`${CHARACTERS[this.session.guard.character].name}還在，光柱沒有反應`)
      this.exitHinted = true
      return
    }
    if (!this.play({ on: 'exit' }, () => this.leave())) this.leave()
  }

  private leave(): void {
    if (this.session.index === CHAPTERS.length - 1) {
      this.setAuto(false)
      this.hud.toast('四季走完，春天又要來了')
    }
    void this.travel((this.session.index + 1) % CHAPTERS.length)
  }

  private toggleMenu(): void {
    if (!this.menu.open && (this.busy || this.dialogue || this.fight || this.paused)) return
    this.menu.toggle()
  }

  /** 互動鍵：對話中為下一句，否則跟身旁的人說話。 */
  private interact(): void {
    if (this.busy || this.paused) return
    if (this.fight) this.hud.confirm()
    else if (this.dialogue) this.dialogue.advance()
    else if (this.nearby) this.play({ on: 'talk', npc: this.nearby.character })
  }

  /** 播放符合事件的劇情；沒有劇情可播時回傳 false。 */
  private play(trigger: StoryTrigger, then: (() => void) | null = null): boolean {
    const beat = this.session.story.pick(this.session.chapter, trigger)
    if (!beat) return false
    if (!this.auto) this.session.walker.stop()
    this.pendingTalk = null
    this.dialogue = new Dialogue(beat)
    this.afterDialogue = then
    return true
  }

  private updateDialogue(dt: number): void {
    const d = this.dialogue
    if (!d) return
    d.update(dt, this.auto, TEXT_SPEED[this.system.settings.text])
    if (!d.done) return
    this.session.story.finish(d.beat)
    const then = this.afterDialogue
    this.dialogue = this.afterDialogue = null
    then?.()
    this.save()
  }

  render(alpha: number, dt: number): void {
    const { walker, progress } = this.session
    const speed = walker.moving && !this.busy ? Math.hypot(walker.x - walker.prevX, walker.z - walker.prevZ) * 60 : 0
    const d = this.dialogue
    this.place(alpha)
    this.field.update(dt, speed, d && !d.complete ? d.line.speaker : null)
    this.hud.setDialogue(d)
    this.hud.setVital(progress)
    this.placePrompt()
    if (this.fight) this.hud.setBattle(this.fight.scene, this.field.aboveFighter('enemy', 0.95), this.auto)
    this.field.render(dt)
  }

  private place(alpha: number): void {
    if (this.fight) this.field.placeFight(this.fight.scene)
    else this.field.placeWalker(this.session.walker, alpha)
  }

  /** 把互動提示放在 NPC 頭上。 */
  private placePrompt(): void {
    const npc = this.dialogue || this.busy ? null : this.nearby
    this.hud.setPrompt(npc && { name: CHARACTERS[npc.character].name, ...this.field.aboveNpc(npc.character, 0.35) })
  }

  click(x: number, y: number): void {
    if (this.busy || this.fight || this.paused) return
    if (this.dialogue) {
      this.dialogue.advance()
      return
    }
    const hit = this.field.pick(x, y)
    if (!hit) return
    if (this.auto) this.setAuto(false)
    this.pendingTalk = null
    const { walker, chapter } = this.session
    const npc = chapter.npcs.find((n) => n.character === hit.npc)
    if (npc) {
      const beside = npcInRange(walker, [npc]) ? walker.cell : cellBeside(walker, npc)
      if (beside && walker.goTo(beside)) this.pendingTalk = npc
    } else if (!walker.goTo(hit.at)) this.hud.toast('那裡過不去')
  }
}

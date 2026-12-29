import * as THREE from 'three'
import { CHARACTERS } from '../content/characters.ts'
import { EQUIPMENT } from '../content/equipment.ts'
import { CHAPTERS } from '../content/story.ts'
import type { EnemyPlacement, NpcPlacement, StoryBeat, StoryTrigger } from '../content/types.ts'
import type { Input } from '../core/input.ts'
import { CharacterView } from '../render/character-view.ts'
import type { Stage } from '../render/stage.ts'
import { findPath } from '../world/pathfinding.ts'
import { WorldView } from '../render/world-view.ts'
import type { Pt } from '../world/types.ts'
import { BattleScene, type Popup } from './battle-scene.ts'
import { Battle, type Command, type Side } from './battle.ts'
import { buildChapterMap, cellBeside, enemyTouched, npcInRange } from './chapter-map.ts'
import { lootName, rollDrops } from './inventory.ts'
import { Menu } from './menu.ts'
import { Progress } from './progress.ts'
import { SKILLS } from '../content/skills.ts'
import { SAVE_VERSION, type SaveData, type SaveStore } from './save.ts'
import type { SystemMenu } from './system-menu.ts'
import { TitleScreen } from './title-screen.ts'
import { Dialogue, TEXT_SPEED } from './dialogue.ts'
import type { Hud } from './hud.ts'
import { StoryDirector } from './story-director.ts'
import { Tour } from './tour.ts'
import { Walker } from './walker.ts'

const HERO = CHARACTERS.hero
/** 等章節標題淡出後才播開場對話。 */
const ENTER_DELAY = 3

export class Game {
  chapter = 0
  auto = false
  walker!: Walker
  tour!: Tour
  readonly story = new StoryDirector()
  dialogue: Dialogue | null = null
  private afterDialogue: (() => void) | null = null
  private npcViews = new Map<string, CharacterView>()
  /** 點擊 NPC 後走過去，抵達時自動開口。 */
  private pendingTalk: NpcPlacement | null = null
  private nearby: NpcPlacement | null = null
  private enterDelay = 0
  fight: { scene: BattleScene; enemy: EnemyPlacement } | null = null
  private enemyViews = new Map<string, CharacterView>()
  /** 本章還在場上的敵人。 */
  private enemies: EnemyPlacement[] = []
  /** 頭目已被擊退的章節。 */
  private readonly cleared = new Set<string>()
  private exitHinted = false
  /** 剛逃離的敵人，走遠之前不會再次開戰。 */
  private escaped: EnemyPlacement | null = null
  readonly progress = new Progress(HERO)
  private readonly menu = new Menu(this.progress)
  private view!: WorldView
  private readonly stage: Stage
  private readonly input: Input
  private readonly hud: Hud
  private readonly player = new CharacterView(HERO, true)
  private readonly focus = new THREE.Vector3()
  private time = 0
  private busy = false
  private readonly raycaster = new THREE.Raycaster()

  /** 停在標題畫面時，背後的世界照常繪製，但不接受操作。 */
  private atTitle = false
  private readonly title = new TitleScreen()
  private readonly system: SystemMenu
  /** null 代表不存檔（開發用網址）。 */
  private readonly saves: SaveStore | null
  private saveFailed = false

  constructor(stage: Stage, input: Input, hud: Hud, system: SystemMenu, saves: SaveStore | null) {
    this.system = system
    this.saves = saves
    stage.apply(system.settings)
    system.onChange = (s) => stage.apply(s)
    system.onTitle = () => void this.toTitle()
    this.menu.onClose = () => this.save()
    this.title.onSettings = () => system.show(true)
    this.title.onContinue = () => void this.begin(true)
    this.title.onNew = () => void this.begin(false)
    hud.onSystem = () => this.openSystem()
    // 關閉分頁或手機切走 App 時補存一次位置
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.save() })
    window.addEventListener('pagehide', () => this.save())
    this.stage = stage
    this.input = input
    this.hud = hud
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
    stage.renderer.domElement.addEventListener('pointerdown', (e) => this.clickMove(e))
  }

  setAuto(on: boolean): void {
    if (this.paused) return
    this.auto = on
    this.pendingTalk = null
    this.walker.stop()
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
      this.hud.showChapter(CHAPTERS[this.chapter])
    })
  }

  private restore(data: SaveData | null): void {
    this.progress.restore(data ?? undefined)
    this.story.seen.clear()
    for (const id of data?.seen ?? []) this.story.seen.add(id)
    this.cleared.clear()
    for (const id of data?.cleared ?? []) this.cleared.add(id)
    this.load(data ? CHAPTERS.findIndex((c) => c.id === data.chapter) : 0, data)
  }

  private snapshot(): SaveData {
    const { progress, walker, tour } = this
    const { inventory } = progress
    const chapter = CHAPTERS[this.chapter]
    return {
      version: SAVE_VERSION, savedAt: Date.now(), chapter: chapter.id, at: walker.cell,
      level: progress.level, exp: progress.exp, hp: progress.hp,
      gear: inventory.gear, equipped: inventory.equipped, bag: inventory.bag,
      seen: [...this.story.seen],
      visited: tour.map.recipe.waypoints.filter((_, i) => tour.visited.has(i)).map((w) => w.name),
      defeated: chapter.enemies.filter((e) => !this.enemies.includes(e)).map((e) => e.id),
      cleared: [...this.cleared],
    }
  }

  /** 自動存檔。戰鬥與轉場途中不存，重開會回到開戰前。 */
  private save(): void {
    if (!this.saves || this.atTitle || this.busy || this.fight) return
    if (this.saves.write(this.snapshot())) this.saveFailed = false
    else if (!this.saveFailed) {
      this.saveFailed = true
      this.hud.toast('無法存檔：瀏覽器不允許儲存資料，關閉後進度會消失')
    }
  }

  load(index: number, from: SaveData | null = null): void {
    const chapter = CHAPTERS[index]
    const map = buildChapterMap(chapter)
    const old = this.view
    if (old) {
      old.scene.remove(this.player.object)
      old.dispose()
    }
    this.chapter = index
    this.view = new WorldView(map)
    this.view.scene.add(this.player.object)
    this.npcViews.clear()
    for (const { character, at } of chapter.npcs) {
      const npc = new CharacterView(CHARACTERS[character])
      npc.object.position.set(at[0] + 0.5, map.heightAt(at[0] + 0.5, at[1] + 0.5), at[1] + 0.5)
      this.npcViews.set(character, npc)
      this.view.scene.add(npc.object)
    }
    this.enemies = chapter.enemies.filter((e) => !from?.defeated.includes(e.id) && !(e.id === chapter.boss && this.cleared.has(chapter.id)))
    this.exitHinted = false
    this.enemyViews.clear()
    for (const { id, character, at } of this.enemies) {
      const enemy = new CharacterView(CHARACTERS[character])
      enemy.object.position.set(at[0] + 0.5, map.heightAt(at[0] + 0.5, at[1] + 0.5), at[1] + 0.5)
      this.enemyViews.set(id, enemy)
      this.view.scene.add(enemy.object)
    }
    this.dialogue = this.afterDialogue = this.pendingTalk = this.nearby = null
    this.enterDelay = ENTER_DELAY
    this.hud.setDialogue(null)
    // 地圖改版後，存檔位置可能變成牆或孤島，這時回到起點
    const at = from && findPath(map, map.recipe.spawn, from.at) ? from.at : map.recipe.spawn
    this.walker = new Walker(map, at)
    // 存檔時若正站在敵人身邊（例如剛逃跑），讀檔後不要立刻開戰
    this.escaped = enemyTouched(this.walker, this.enemies)
    this.tour = new Tour(map)
    map.recipe.waypoints.forEach((w, i) => {
      if (!from?.visited.includes(w.name)) return
      this.tour.visited.add(i)
      this.view.markVisited(i)
    })
    this.stage.setView(this.view)
    this.place(1)
    this.stage.follow(this.focus, 0, true)
    this.hud.showChapter(CHAPTERS[index])
    this.refreshGoal()
  }

  /** 仍擋住出口的頭目。 */
  private get guard(): EnemyPlacement | null {
    return this.enemies.find((e) => e.id === CHAPTERS[this.chapter].boss) ?? null
  }

  private refreshGoal(): void {
    const { guard, tour } = this
    this.view.setPortal(!guard)
    this.hud.setProgress(tour.visited.size, tour.total, guard && CHARACTERS[guard.character].name)
  }

  /** 自動行走的下一站：景點 → 其餘敵人 → 頭目 → 出口；受傷時先去休息。 */
  private autoTarget(): Pt {
    const { tour, guard, progress } = this
    if (tour.visited.size < tour.total) return tour.target
    const foe = guard && (this.enemies.find((e) => e !== guard) ?? guard)
    if (!foe) return tour.target
    return progress.hp < progress.stats.hp * 0.8 ? this.restNear(foe.at) : foe.at
  }

  /** 離 at 最近的休息處；還沒造訪任何景點時為起點。 */
  private restNear([x, z]: Pt): Pt {
    const { recipe } = this.tour.map
    const dist = (p: Pt) => Math.hypot(p[0] - x, p[1] - z)
    const spots = recipe.waypoints.filter((_, i) => this.tour.visited.has(i)).map((w) => w.at)
    return spots.sort((a, b) => dist(a) - dist(b))[0] ?? recipe.spawn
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
    this.walker.stop()
    this.pendingTalk = this.nearby = null
    void this.cut(() => {
      const scene = new BattleScene(new Battle(HERO, CHARACTERS[enemy.character], Math.random, {
        stats: this.progress.stats, hp: this.progress.hp, skills: this.progress.skills, bag: this.progress.inventory.bag,
      }))
      scene.onPopup = (p) => this.popup(p)
      this.fight = { scene, enemy }
      this.stage.setShot('battle')
      this.setBystanders(false)
      this.place(1)
      this.stage.follow(this.focus, 0, true)
    })
  }

  private endBattle(): void {
    const { scene, enemy } = this.fight!
    const { result } = scene.battle
    const foe = CHARACTERS[enemy.character]
    void this.cut(() => {
      this.fight = null
      this.hud.setBattle(null)
      this.stage.setShot('field')
      this.setBystanders(true)
      this.player.pose()
      const view = this.enemyViews.get(enemy.id)!
      const messages: string[] = []
      this.progress.hp = scene.battle.hero.hp
      if (result === 'win') {
        messages.push(`擊退了${foe.name}　經驗 +${foe.exp ?? 0}`)
        for (const id of rollDrops(foe, this.progress.inventory)) {
          this.progress.inventory.add(id)
          messages.push(`獲得「${lootName(id)}」${id in EQUIPMENT ? '，可在背包換上' : ''}`)
        }
        const { levels, learned } = this.progress.gain(foe.exp ?? 0)
        if (levels) messages.push(`升到 ${this.progress.level} 級！體力全滿`)
        for (const id of learned) messages.push(`學會了「${SKILLS[id].name}」：${SKILLS[id].description}`)
        const chapter = CHAPTERS[this.chapter]
        if (enemy.id === chapter.boss) {
          this.cleared.add(chapter.id)
          messages.push('光柱亮了起來')
        }
        this.enemies = this.enemies.filter((e) => e !== enemy)
        this.enemyViews.delete(enemy.id)
        this.view.scene.remove(view.object)
        view.dispose()
      } else {
        view.pose()
        const { map } = this.walker
        view.object.position.set(enemy.at[0] + 0.5, map.heightAt(enemy.at[0] + 0.5, enemy.at[1] + 0.5), enemy.at[1] + 0.5)
        if (result === 'fled') {
          this.escaped = enemy
          view.setColor(foe.appearance.color)
          messages.push('總算逃掉了')
        } else {
          this.walker = new Walker(map, this.restNear(enemy.at))
          this.progress.rest()
          view.setColor(foe.appearance.color)
          messages.push('醒來時，已經回到了休息的地方')
          // 自動行走打輸頭目就停手，不要無限重試
          if (this.auto && enemy === this.guard) {
            this.setAuto(false)
            messages.push('先練練功或換上更好的裝備吧')
          }
        }
      }
      this.place(1)
      this.stage.follow(this.focus, 0, true)
      this.refreshGoal()
      this.hud.toast(...messages)
      if (result === 'win') this.play({ on: 'win', enemy: enemy.id })
    })
  }

  /** 戰鬥時收起景點標記、NPC 與其他敵人，舞台上只留雙方。 */
  private setBystanders(visible: boolean): void {
    this.view.guides.visible = visible
    for (const npc of this.npcViews.values()) npc.object.visible = visible
    for (const [id, enemy] of this.enemyViews) enemy.object.visible = visible || id === this.fight?.enemy.id
  }

  private command(c: Command): void {
    if (!this.busy) this.fight?.scene.command(c)
  }

  /** 戰鬥中雙方的原位（世界座標）。 */
  private battleSpot(side: Side): THREE.Vector3 {
    const { map } = this.walker
    const [x, z] = map.recipe.arena!
    return new THREE.Vector3(x + 0.5 + (side === 'hero' ? -2.2 : 2.2), map.heightAt(x + 0.5, z + 0.5), z + 0.5)
  }

  private fighterHeight(side: Side): number {
    return this.fight!.scene.battle[side].def.appearance.size[1]
  }

  private popup(p: Popup): void {
    const at = this.battleSpot(p.side)
    at.y += this.fighterHeight(p.side) + 0.35
    const { x, y } = this.toScreen(at)
    this.hud.popup(p, x, y)
  }

  /** 世界座標 → 畫面 CSS 座標。 */
  private toScreen(at: THREE.Vector3): { x: number; y: number } {
    const p = at.clone().project(this.stage.camera)
    return { x: ((p.x + 1) / 2) * this.stage.width, y: ((1 - p.y) / 2) * this.stage.height }
  }

  update(dt: number): void {
    if (this.busy || this.dialogue || this.fight || this.paused) {
      this.walker.hold()
      if (this.busy || this.paused) return
      if (this.fight) {
        this.fight.scene.update(dt, this.auto)
        if (this.fight.scene.finished) this.endBattle()
      } else this.updateDialogue(dt)
      return
    }
    const { walker, tour } = this
    if (this.enterDelay > 0) {
      this.enterDelay -= dt
      if (this.enterDelay <= 0 && this.play({ on: 'enter' })) return
    }
    const dir = this.input.direction()
    if (dir && this.auto) this.setAuto(false)
    if (dir) this.pendingTalk = null
    if (this.auto && !walker.following) walker.goTo(this.autoTarget())
    walker.update(dt, dir, this.input.running || this.auto ? HERO.move.run : HERO.move.walk)

    const reached = tour.visit(walker.x, walker.z)
    if (reached) {
      this.view.markVisited(walker.map.recipe.waypoints.indexOf(reached))
      this.refreshGoal()
      this.hud.toast(reached.name, ...(this.progress.rest() ? ['稍作休息，體力恢復了'] : []))
      this.save()
      if (this.play({ on: 'waypoint', name: reached.name })) return
    } else if (tour.atRest(walker.x, walker.z) && this.progress.rest()) this.hud.toast('稍作休息，體力恢復了')
    if (this.escaped) {
      const [x, z] = this.escaped.at
      if (Math.hypot(x + 0.5 - walker.x, z + 0.5 - walker.z) > 2.2) this.escaped = null
    }
    const foe = enemyTouched(walker, this.enemies.filter((e) => e !== this.escaped))
    if (foe) {
      if (!this.play({ on: 'battle', enemy: foe.id }, () => this.startBattle(foe))) this.startBattle(foe)
      return
    }
    this.nearby = npcInRange(walker, CHAPTERS[this.chapter].npcs)
    if (this.pendingTalk && !walker.following) {
      const target = this.pendingTalk
      this.pendingTalk = null
      if (this.nearby === target && this.play({ on: 'talk', npc: target.character })) return
    }
    if (!tour.atExit(walker.x, walker.z)) {
      this.exitHinted = false
      return
    }
    if (this.guard) {
      if (!this.exitHinted) this.hud.toast(`${CHARACTERS[this.guard.character].name}還在，光柱沒有反應`)
      this.exitHinted = true
      return
    }
    if (!this.play({ on: 'exit' }, () => this.leave())) this.leave()
  }

  private leave(): void {
    if (this.chapter === CHAPTERS.length - 1) {
      this.setAuto(false)
      this.hud.toast('四季走完，春天又要來了')
    }
    void this.travel((this.chapter + 1) % CHAPTERS.length)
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
    const beat: StoryBeat | null = this.story.pick(CHAPTERS[this.chapter], trigger)
    if (!beat) return false
    if (!this.auto) this.walker.stop()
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
    this.story.finish(d.beat)
    const then = this.afterDialogue
    this.dialogue = this.afterDialogue = null
    then?.()
    this.save()
  }

  render(alpha: number, dt: number): void {
    this.time += dt
    const speed = this.walker.moving && !this.busy ? Math.hypot(this.walker.x - this.walker.prevX, this.walker.z - this.walker.prevZ) * 60 : 0
    this.place(alpha)
    this.player.update(dt, speed)
    this.stage.follow(this.focus, dt)
    const speaker = this.dialogue?.line.speaker
    for (const [id, npc] of this.npcViews) npc.idle(this.time, id === speaker && !this.dialogue!.complete)
    for (const enemy of this.enemyViews.values()) enemy.idle(this.time, false)
    this.view.update(this.time, this.focus)
    this.hud.setDialogue(this.dialogue)
    this.hud.setVital(this.progress)
    this.placePrompt()
    this.drawBattle()
    this.stage.render(dt)
  }

  private drawBattle(): void {
    if (!this.fight) return
    const at = this.battleSpot('enemy')
    at.y += this.fighterHeight('enemy') + 0.95
    this.hud.setBattle(this.fight.scene, this.toScreen(at), this.auto)
  }

  private place(alpha: number): void {
    if (this.fight) {
      const { scene, enemy } = this.fight
      for (const [side, view] of [['hero', this.player], ['enemy', this.enemyViews.get(enemy.id)!]] as const) {
        const pose = scene.pose(side)
        const color = side === 'enemy' && CHARACTERS[enemy.character].phases?.[scene.phase]?.color
        if (color) view.setColor(color)
        view.object.position.copy(this.battleSpot(side))
        view.object.position.x += side === 'hero' ? pose.x : -pose.x
        view.pose(pose.scaleX, pose.scaleY, pose.flash)
      }
      this.focus.copy(this.battleSpot('hero')).lerp(this.battleSpot('enemy'), 0.5)
      this.focus.y += 0.35
      return
    }
    const { walker } = this
    const x = walker.prevX + (walker.x - walker.prevX) * alpha
    const z = walker.prevZ + (walker.z - walker.prevZ) * alpha
    const y = walker.map.heightAt(x, z)
    this.player.object.position.set(x, y, z)
    this.focus.set(x, y + 0.6, z)
  }

  /** 把互動提示放在 NPC 頭上。 */
  private placePrompt(): void {
    const npc = this.dialogue || this.busy ? null : this.nearby
    if (!npc) {
      this.hud.setPrompt(null)
      return
    }
    const def = CHARACTERS[npc.character]
    const at = this.npcViews.get(npc.character)!.object.position.clone()
    at.y += def.appearance.size[1] + 0.35
    this.hud.setPrompt({ name: def.name, ...this.toScreen(at) })
  }

  private clickMove(e: PointerEvent): void {
    if (this.busy || this.fight || this.paused) return
    if (this.dialogue) {
      this.dialogue.advance()
      return
    }
    const ndc = new THREE.Vector2((e.clientX / this.stage.width) * 2 - 1, 1 - (e.clientY / this.stage.height) * 2)
    this.raycaster.setFromCamera(ndc, this.stage.camera)
    const hit = this.raycaster.intersectObject(this.view.ground)[0]
    if (!hit) return
    if (this.auto) this.setAuto(false)
    this.pendingTalk = null
    for (const npc of CHAPTERS[this.chapter].npcs) {
      const body = this.raycaster.intersectObject(this.npcViews.get(npc.character)!.object)[0]
      if (!body || body.distance > hit.distance) continue
      const beside = npcInRange(this.walker, [npc]) ? this.walker.cell : cellBeside(this.walker, npc)
      if (beside && this.walker.goTo(beside)) this.pendingTalk = npc
      return
    }
    if (!this.walker.goTo([Math.floor(hit.point.x), Math.floor(hit.point.z)])) this.hud.toast('那裡過不去')
  }
}

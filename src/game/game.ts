import * as THREE from 'three'
import { CHARACTERS } from '../content/characters.ts'
import { CHAPTERS } from '../content/story.ts'
import type { EnemyPlacement, NpcPlacement, StoryBeat, StoryTrigger } from '../content/types.ts'
import type { Input } from '../core/input.ts'
import { CharacterView } from '../render/character-view.ts'
import type { Stage } from '../render/stage.ts'
import { WorldView } from '../render/world-view.ts'
import { BattleScene, type Popup } from './battle-scene.ts'
import { Battle, type Command, type Side } from './battle.ts'
import { buildChapterMap, cellBeside, enemyTouched, npcInRange } from './chapter-map.ts'
import { Dialogue } from './dialogue.ts'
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
  private view!: WorldView
  private readonly stage: Stage
  private readonly input: Input
  private readonly hud: Hud
  private readonly player = new CharacterView(HERO, true)
  private readonly focus = new THREE.Vector3()
  private time = 0
  private busy = false
  private readonly raycaster = new THREE.Raycaster()

  constructor(stage: Stage, input: Input, hud: Hud) {
    this.stage = stage
    this.input = input
    this.hud = hud
    input.onPress('KeyP', () => this.setAuto(!this.auto))
    for (const code of ['KeyE', 'Space', 'Enter']) input.onPress(code, () => this.interact())
    for (const code of ['KeyW', 'ArrowUp', 'KeyA', 'ArrowLeft', 'KeyS', 'ArrowDown', 'KeyD', 'ArrowRight']) {
      input.onPress(code, () => { if (this.fight) hud.switchCommand() })
    }
    hud.onInteract = () => this.interact()
    hud.onCommand = (c) => this.command(c)
    CHAPTERS.forEach((_, i) => input.onPress(`Digit${i + 1}`, () => void this.travel(i)))
    hud.onAuto = () => this.setAuto(!this.auto)
    hud.onChapter = (i) => void this.travel(i)
    stage.renderer.domElement.addEventListener('pointerdown', (e) => this.clickMove(e))
  }

  setAuto(on: boolean): void {
    this.auto = on
    this.pendingTalk = null
    this.walker.stop()
    this.hud.setAuto(on)
  }

  load(index: number): void {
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
    this.enemies = [...chapter.enemies]
    this.enemyViews.clear()
    for (const { id, character, at } of chapter.enemies) {
      const enemy = new CharacterView(CHARACTERS[character])
      enemy.object.position.set(at[0] + 0.5, map.heightAt(at[0] + 0.5, at[1] + 0.5), at[1] + 0.5)
      this.enemyViews.set(id, enemy)
      this.view.scene.add(enemy.object)
    }
    this.dialogue = this.afterDialogue = this.pendingTalk = this.nearby = null
    this.enterDelay = ENTER_DELAY
    this.hud.setDialogue(null)
    this.walker = new Walker(map, map.recipe.spawn)
    this.tour = new Tour(map)
    this.stage.setView(this.view)
    this.place(1)
    this.stage.follow(this.focus, 0, true)
    this.hud.showChapter(CHAPTERS[index])
    this.hud.setProgress(0, this.tour.total)
  }

  /** 淡出 → 換地圖 → 淡入。 */
  async travel(index: number): Promise<void> {
    if (this.fight) return
    await this.cut(() => this.load(index))
  }

  /** 在黑幕後切換畫面；期間不接受操作。 */
  private async cut(change: () => void): Promise<void> {
    if (this.busy) return
    this.busy = true
    await this.hud.fade(true)
    change()
    this.busy = false
    await this.hud.fade(false)
  }

  private startBattle(enemy: EnemyPlacement): void {
    this.walker.stop()
    this.pendingTalk = this.nearby = null
    void this.cut(() => {
      const scene = new BattleScene(new Battle(HERO, CHARACTERS[enemy.character]))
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
    const won = scene.battle.result === 'win'
    const name = CHARACTERS[enemy.character].name
    void this.cut(() => {
      this.fight = null
      this.hud.setBattle(null)
      this.stage.setShot('field')
      this.setBystanders(true)
      this.player.pose()
      const view = this.enemyViews.get(enemy.id)!
      if (won) {
        this.enemies = this.enemies.filter((e) => e !== enemy)
        this.enemyViews.delete(enemy.id)
        this.view.scene.remove(view.object)
        view.dispose()
      } else {
        view.pose()
        const { map } = this.walker
        view.object.position.set(enemy.at[0] + 0.5, map.heightAt(enemy.at[0] + 0.5, enemy.at[1] + 0.5), enemy.at[1] + 0.5)
        this.walker = new Walker(map, map.recipe.spawn)
      }
      this.place(1)
      this.stage.follow(this.focus, 0, true)
      this.hud.toast(won ? `擊退了${name}` : '醒來時，已經回到了入口')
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

  private popup(p: Popup): void {
    const at = this.battleSpot(p.side)
    at.y += 1.25
    const { x, y } = this.toScreen(at)
    this.hud.popup(p, x, y)
  }

  /** 世界座標 → 畫面 CSS 座標。 */
  private toScreen(at: THREE.Vector3): { x: number; y: number } {
    const p = at.clone().project(this.stage.camera)
    return { x: ((p.x + 1) / 2) * this.stage.width, y: ((1 - p.y) / 2) * this.stage.height }
  }

  update(dt: number): void {
    if (this.busy || this.dialogue || this.fight) {
      this.walker.hold()
      if (this.busy) return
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
    if (this.auto && !walker.following) walker.goTo(tour.target)
    walker.update(dt, dir, this.input.running || this.auto ? HERO.move.run : HERO.move.walk)

    const reached = tour.visit(walker.x, walker.z)
    if (reached) {
      this.view.hideMarker(walker.map.recipe.waypoints.indexOf(reached))
      this.hud.setProgress(tour.visited.size, tour.total)
      this.hud.toast(reached.name)
      if (this.play({ on: 'waypoint', name: reached.name })) return
    }
    const foe = enemyTouched(walker, this.enemies)
    if (foe) {
      this.startBattle(foe)
      return
    }
    this.nearby = npcInRange(walker, CHAPTERS[this.chapter].npcs)
    if (this.pendingTalk && !walker.following) {
      const target = this.pendingTalk
      this.pendingTalk = null
      if (this.nearby === target && this.play({ on: 'talk', npc: target.character })) return
    }
    if (tour.atExit(walker.x, walker.z) && !this.play({ on: 'exit' }, () => this.leave())) this.leave()
  }

  private leave(): void {
    if (this.chapter === CHAPTERS.length - 1) {
      this.setAuto(false)
      this.hud.toast('四季走完，春天又要來了')
    }
    void this.travel((this.chapter + 1) % CHAPTERS.length)
  }

  /** 互動鍵：對話中為下一句，否則跟身旁的人說話。 */
  private interact(): void {
    if (this.busy) return
    if (this.fight) this.command(this.hud.selected)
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
    d.update(dt, this.auto)
    if (!d.done) return
    this.story.finish(d.beat)
    const then = this.afterDialogue
    this.dialogue = this.afterDialogue = null
    then?.()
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
    this.placePrompt()
    this.drawBattle()
    this.stage.render(dt)
  }

  private drawBattle(): void {
    if (!this.fight) return
    const at = this.battleSpot('enemy')
    at.y += 1.75
    this.hud.setBattle(this.fight.scene, this.toScreen(at), this.auto)
  }

  private place(alpha: number): void {
    if (this.fight) {
      const { scene, enemy } = this.fight
      for (const [side, view] of [['hero', this.player], ['enemy', this.enemyViews.get(enemy.id)!]] as const) {
        const pose = scene.pose(side)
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
    if (this.busy || this.fight) return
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

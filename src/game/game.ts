import * as THREE from 'three'
import { CHARACTERS } from '../content/characters.ts'
import { CHAPTERS } from '../content/story.ts'
import type { NpcPlacement, StoryBeat, StoryTrigger } from '../content/types.ts'
import type { Input } from '../core/input.ts'
import { CharacterView } from '../render/character-view.ts'
import type { Stage } from '../render/stage.ts'
import { WorldView } from '../render/world-view.ts'
import { buildChapterMap, cellBeside, npcInRange } from './chapter-map.ts'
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
    hud.onInteract = () => this.interact()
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
    if (this.busy) return
    this.busy = true
    await this.hud.fade(true)
    this.load(index)
    this.busy = false
    await this.hud.fade(false)
  }

  update(dt: number): void {
    if (this.busy || this.dialogue) {
      this.walker.hold()
      if (!this.busy) this.updateDialogue(dt)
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
    if (this.dialogue) this.dialogue.advance()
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
    this.view.update(this.time, this.focus)
    this.hud.setDialogue(this.dialogue)
    this.placePrompt()
    this.stage.render(dt)
  }

  private place(alpha: number): void {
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
    at.project(this.stage.camera)
    this.hud.setPrompt({ name: def.name, x: ((at.x + 1) / 2) * this.stage.width, y: ((1 - at.y) / 2) * this.stage.height })
  }

  private clickMove(e: PointerEvent): void {
    if (this.busy) return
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

import * as THREE from 'three'
import { CHARACTERS } from '../content/characters.ts'
import { MAPS } from '../content/maps/index.ts'
import { CHAPTERS } from '../content/story.ts'
import type { Input } from '../core/input.ts'
import { PlayerView } from '../render/player-view.ts'
import type { Stage } from '../render/stage.ts'
import { WorldView } from '../render/world-view.ts'
import { GameMap } from '../world/game-map.ts'
import type { Hud } from './hud.ts'
import { Tour } from './tour.ts'
import { Walker } from './walker.ts'

const HERO = CHARACTERS.hero

export class Game {
  chapter = 0
  auto = false
  walker!: Walker
  tour!: Tour
  private view!: WorldView
  private readonly stage: Stage
  private readonly input: Input
  private readonly hud: Hud
  private readonly player = new PlayerView(HERO)
  private readonly focus = new THREE.Vector3()
  private time = 0
  private busy = false
  private readonly raycaster = new THREE.Raycaster()

  constructor(stage: Stage, input: Input, hud: Hud) {
    this.stage = stage
    this.input = input
    this.hud = hud
    input.onPress('KeyP', () => this.setAuto(!this.auto))
    CHAPTERS.forEach((_, i) => input.onPress(`Digit${i + 1}`, () => void this.travel(i)))
    hud.onAuto = () => this.setAuto(!this.auto)
    hud.onChapter = (i) => void this.travel(i)
    stage.renderer.domElement.addEventListener('pointerdown', (e) => this.clickMove(e))
  }

  setAuto(on: boolean): void {
    this.auto = on
    this.walker.stop()
    this.hud.setAuto(on)
  }

  load(index: number): void {
    const map = new GameMap(MAPS[CHAPTERS[index].mapId])
    const old = this.view
    if (old) {
      old.scene.remove(this.player.object)
      old.dispose()
    }
    this.chapter = index
    this.view = new WorldView(map)
    this.view.scene.add(this.player.object)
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
    if (this.busy) {
      this.walker.prevX = this.walker.x
      this.walker.prevZ = this.walker.z
      return
    }
    const { walker, tour } = this
    const dir = this.input.direction()
    if (dir && this.auto) this.setAuto(false)
    if (this.auto && !walker.following) walker.goTo(tour.target)
    walker.update(dt, dir, this.input.running || this.auto ? HERO.move.run : HERO.move.walk)

    const reached = tour.visit(walker.x, walker.z)
    if (reached) {
      this.view.hideMarker(walker.map.recipe.waypoints.indexOf(reached))
      this.hud.setProgress(tour.visited.size, tour.total)
      this.hud.toast(reached.name)
    }
    if (tour.atExit(walker.x, walker.z)) {
      const last = this.chapter === CHAPTERS.length - 1
      if (last) {
        this.setAuto(false)
        this.hud.toast('四季走完，春天又要來了')
      }
      void this.travel((this.chapter + 1) % CHAPTERS.length)
    }
  }

  render(alpha: number, dt: number): void {
    this.time += dt
    const speed = this.walker.moving && !this.busy ? Math.hypot(this.walker.x - this.walker.prevX, this.walker.z - this.walker.prevZ) * 60 : 0
    this.place(alpha)
    this.player.update(dt, speed)
    this.stage.follow(this.focus, dt)
    this.view.update(this.time, this.focus)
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

  private clickMove(e: PointerEvent): void {
    if (this.busy) return
    const ndc = new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2)
    this.raycaster.setFromCamera(ndc, this.stage.camera)
    const hit = this.raycaster.intersectObject(this.view.ground)[0]
    if (!hit) return
    if (this.auto) this.setAuto(false)
    if (!this.walker.goTo([Math.floor(hit.point.x), Math.floor(hit.point.z)])) this.hud.toast('那裡過不去')
  }
}

import * as THREE from 'three'
import type { BattleScene, Side } from '../battle/index.ts'
import { CHARACTERS } from '../characters/index.ts'
import type { Actor } from '../content/acts/index.ts'
import type { GameMap, Pt, Walker } from '../content/maps/index.ts'
import type { EnemyPlacement } from '../content/story/index.ts'
import { CharacterView, type Stage, WorldView } from '../render/index.ts'
import { HERO, type Session } from './session.ts'

/** 畫面上的位置，單位是 CSS 像素。 */
export interface ScreenPoint {
  x: number
  y: number
}

/** 戰鬥時雙方離舞台中央的距離。 */
const STANCE = 2.2

/**
 * 場上的 3D：地圖、主角、NPC、敵人的模型，鏡頭要看哪裡，以及格子與畫面座標的換算。
 * app 裡只有這裡碰 Three.js；它只照吩咐擺放，不決定發生什麼事。
 */
export class Field {
  readonly stage: Stage
  private player = new CharacterView(HERO, true)
  /** 玩家正在操控的角色 id；同一個人不同年紀是不同的角色。 */
  private playing = HERO.id
  private readonly npcs = new Map<string, CharacterView>()
  private readonly enemies = new Map<string, CharacterView>()
  private view!: WorldView
  private map!: GameMap
  /** 戰鬥中的對手。 */
  private foe: EnemyPlacement | null = null
  private readonly focus = new THREE.Vector3()
  private readonly raycaster = new THREE.Raycaster()
  private time = 0

  constructor(stage: Stage) {
    this.stage = stage
  }

  /** 換上 session 目前這一章的地圖、NPC 與敵人。 */
  load(session: Session): void {
    const old = this.view
    if (old) {
      // 主角先離開，才不會跟著舊場景一起被釋放
      old.scene.remove(this.player.object)
      old.dispose()
    }
    const { run } = session
    const playing = run?.hero.who ?? HERO.id
    if (playing !== this.playing) {
      this.player.dispose()
      this.player = new CharacterView(CHARACTERS[playing], true)
      this.playing = playing
    }
    this.map = session.walker.map
    this.view = new WorldView(this.map)
    this.view.scene.add(this.player.object)
    this.npcs.clear()
    for (const [who, actor] of run?.cast ?? []) this.npcs.set(who, this.stand(who, actor.walker.cell))
    for (const { character, at } of session.chapter.npcs) this.npcs.set(character, this.stand(character, at))
    this.enemies.clear()
    for (const { id, character, at } of session.enemies) this.enemies.set(id, this.stand(character, at))
    for (const i of session.tour.visited) this.view.markVisited(i)
    this.stage.setView(this.view)
  }

  /** 讓一個人物站上地圖的某一格。 */
  private stand(character: string, at: Pt): CharacterView {
    const view = new CharacterView(CHARACTERS[character])
    view.object.position.copy(this.spot(at))
    this.view.scene.add(view.object)
    return view
  }

  /** 格子中央的地面。 */
  private spot([x, z]: Pt): THREE.Vector3 {
    return new THREE.Vector3(x + 0.5, this.map.heightAt(x + 0.5, z + 0.5), z + 0.5)
  }

  markVisited(waypoint: number): void {
    this.view.markVisited(waypoint)
  }

  /** 出口的光柱亮不亮。 */
  setPortal(open: boolean): void {
    this.view.setPortal(open)
  }

  /** 每個人放在走到一半的位置，鏡頭看著主角。alpha 是這一格走了幾成。 */
  placeWalker({ walker, run }: Session, alpha: number): void {
    this.put(this.player, walker, alpha)
    this.focus.copy(this.player.object.position)
    this.focus.y += 0.6
    if (!run) return
    for (const [who, view] of this.npcs) {
      const actor: Actor | undefined = run.cast.get(who)
      view.object.visible = !!actor
      if (actor) this.put(view, actor.walker, alpha)
    }
  }

  private put(view: CharacterView, { x, z, prevX, prevZ, map }: Walker, alpha: number): void {
    const px = prevX + (x - prevX) * alpha
    const pz = prevZ + (z - prevZ) * alpha
    view.object.position.set(px, map.heightAt(px, pz), pz)
    view.speed = Math.hypot(x - prevX, z - prevZ) * 60
  }

  /** 換成戰鬥鏡頭，舞台上只留雙方：收起景點標記、NPC 與其他敵人。 */
  enterBattle(foe: EnemyPlacement): void {
    this.foe = foe
    this.stage.setShot('battle')
    this.showBystanders(false)
  }

  leaveBattle(): void {
    this.foe = null
    this.stage.setShot('field')
    this.showBystanders(true)
    this.player.pose()
  }

  private showBystanders(visible: boolean): void {
    this.view.guides.visible = visible
    for (const npc of this.npcs.values()) npc.object.visible = visible
    for (const [id, enemy] of this.enemies) enemy.object.visible = visible || id === this.foe?.id
  }

  /** 雙方照戰鬥演出的姿勢站好，鏡頭看著兩人中間。 */
  placeFight(scene: BattleScene): void {
    const foe = this.foe!
    for (const [side, view] of [['hero', this.player], ['enemy', this.enemies.get(foe.id)!]] as const) {
      const pose = scene.pose(side)
      const color = side === 'enemy' && CHARACTERS[foe.character].phases?.[scene.phase]?.color
      if (color) view.setColor(color)
      view.object.position.copy(this.battleSpot(side))
      view.object.position.x += side === 'hero' ? pose.x : -pose.x
      view.pose(pose.scaleX, pose.scaleY, pose.flash)
    }
    this.focus.copy(this.battleSpot('hero')).lerp(this.battleSpot('enemy'), 0.5)
    this.focus.y += 0.35
  }

  /** 戰鬥中雙方的原位。 */
  private battleSpot(side: Side): THREE.Vector3 {
    const at = this.spot(this.map.recipe.arena!)
    at.x += side === 'hero' ? -STANCE : STANCE
    return at
  }

  /** 打贏後對手退場。 */
  removeEnemy(id: string): void {
    const view = this.enemies.get(id)!
    this.enemies.delete(id)
    this.view.scene.remove(view.object)
    view.dispose()
  }

  /** 沒打贏時，對手恢復原樣站回原地。 */
  resetEnemy({ id, character, at }: EnemyPlacement): void {
    const view = this.enemies.get(id)!
    view.pose()
    view.object.position.copy(this.spot(at))
    view.setColor(CHARACTERS[character].appearance.color)
  }

  /** 鏡頭直接就位。換地圖或進出戰鬥時用，平常由 update 平滑跟上。 */
  snap(): void {
    this.stage.follow(this.focus, 0, true)
  }

  /** 每次繪製前推進動畫與鏡頭。talking 是正在說話的人物。 */
  update(dt: number, talking: string | null): void {
    this.time += dt
    this.player.update(dt)
    this.stage.follow(this.focus, dt)
    for (const [id, npc] of this.npcs) {
      if (npc.speed > 0) npc.update(dt)
      else npc.idle(this.time, id === talking)
    }
    for (const enemy of this.enemies.values()) enemy.idle(this.time, false)
    this.view.update(this.time, this.focus)
  }

  render(dt: number): void {
    this.stage.render(dt)
  }

  /** NPC 頭頂上方 gap 格處，在畫面上的位置。 */
  aboveNpc(character: string, gap: number): ScreenPoint {
    return this.above(this.npcs.get(character)!.object.position, character, gap)
  }

  /** 戰鬥中某一方原位的頭頂上方 gap 格處，在畫面上的位置。 */
  aboveFighter(side: Side, gap: number): ScreenPoint {
    return this.above(this.battleSpot(side), side === 'hero' ? HERO.id : this.foe!.character, gap)
  }

  private above(feet: THREE.Vector3, character: string, gap: number): ScreenPoint {
    const p = feet.clone()
    p.y += CHARACTERS[character].appearance.size[1] + gap
    p.project(this.stage.camera)
    return { x: ((p.x + 1) / 2) * this.stage.width, y: ((1 - p.y) / 2) * this.stage.height }
  }

  /** 畫面上這一點是哪一格，以及是否點在某個 NPC 身上；沒點到地面回傳 null。 */
  pick(x: number, y: number): { at: Pt; npc: string | null } | null {
    const ndc = new THREE.Vector2((x / this.stage.width) * 2 - 1, 1 - (y / this.stage.height) * 2)
    this.raycaster.setFromCamera(ndc, this.stage.camera)
    const hit = this.raycaster.intersectObject(this.view.ground)[0]
    if (!hit) return null
    const at: Pt = [Math.floor(hit.point.x), Math.floor(hit.point.z)]
    for (const [npc, view] of this.npcs) {
      const body = this.raycaster.intersectObject(view.object)[0]
      if (body && body.distance <= hit.distance) return { at, npc }
    }
    return { at, npc: null }
  }
}

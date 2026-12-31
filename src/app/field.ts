import * as THREE from 'three'
import type { BattleScene, Side } from '../battle/index.ts'
import { type CharacterDef, CHARACTERS } from '../characters/index.ts'
import { type Actor, type ActRun, type CameraView, looksOf } from '../content/acts/index.ts'
import type { GameMap, Pt, Walker } from '../content/maps/index.ts'
import type { EnemyPlacement } from '../content/story/index.ts'
import { ActView, type BodyStance, type CharacterView, characterView, type Direction, preloadLook, type Stage, WorldView } from '../render/index.ts'
import type { Room } from '../ui/index.ts'
import { HERO, type Session } from './session.ts'

/** 畫面上的位置，單位是 CSS 像素。 */
export interface ScreenPoint {
  x: number
  y: number
}

/** 戰鬥時雙方離舞台中央的距離。 */
const STANCE = 2.2
/** 離主角這麼近的人，算是同一個畫面裡的。 */
const TOGETHER = 9
/** 劇情裡的姿勢，畫出來是哪一種。 */
const BODY: Record<Actor['pose'], BodyStance> = { breathe: 'breathe', stand: 'carry', crouch: 'crouch', sit: 'sit', bow: 'bow', busy: 'busy', draw: 'draw', pour: 'pour', guard: 'guard', lunge: 'strike' }

/**
 * 場上的 3D：地圖、主角、NPC、敵人的模型，鏡頭要看哪裡，以及格子與畫面座標的換算。
 * app 裡只有這裡碰 Three.js；它只照吩咐擺放，不決定發生什麼事。
 */
export class Field {
  readonly stage: Stage
  private player: CharacterView
  /** 玩家正在操控的角色 id；同一個人不同年紀是不同的角色。 */
  private playing = HERO.id
  private readonly npcs = new Map<string, CharacterView>()
  private readonly enemies = new Map<string, CharacterView>()
  /** 只有聲音的人在哪一格。 */
  private hidden = new Map<string, Pt>()
  private view!: WorldView
  /** 照關卡走時多畫的東西。 */
  private extras: ActView | null = null
  private map!: GameMap
  private tone: string | undefined
  /** 已經交給鏡頭的那一個指示。 */
  private viewed: CameraView | null = null
  /** 戰鬥中的對手。 */
  private foe: EnemyPlacement | null = null
  private readonly focus = new THREE.Vector3()
  private readonly raycaster = new THREE.Raycaster()
  private time = 0

  constructor(stage: Stage) {
    this.stage = stage
    this.player = this.person(HERO, true)
  }

  /** 換上 session 目前這一章的地圖、NPC 與敵人。 */
  load(session: Session): void {
    const { run } = session
    const tone = run?.def.tone
    // 緊接著的一關是同一張地圖、同一個時刻，場景留著用，畫面才不會頓一下
    if (run && this.map === run.map && this.tone === tone) { this.populate(session); return }
    this.tone = tone
    const old = this.view
    if (old) {
      // 主角先離開，才不會跟著舊場景一起被釋放
      old.scene.remove(this.player.object)
      old.dispose()
    }
    const playing = run?.hero.who ?? HERO.id
    if (playing !== this.playing) {
      this.player.dispose()
      this.player = this.person(CHARACTERS[playing], true)
      this.playing = playing
    }
    this.map = session.walker.map
    this.view = new WorldView(this.map, tone)
    this.view.scene.add(this.player.object)
    this.player.light = this.view.peopleLight
    this.extras = run && new ActView(this.map)
    if (this.extras) this.view.scene.add(this.extras.object)
    this.npcs.clear()
    this.enemies.clear()
    this.populate(session)
    this.viewed = run?.view ?? null
    this.stage.setView(this.view)
    this.stage.direct(this.viewed && this.aim(this.viewed, 0))
  }

  /** 讓這一章或這一關的人與小物就位。還在場上的人留著。 */
  private populate(session: Session): void {
    const { run } = session
    this.hidden = new Map((run?.def.cast ?? []).filter((c) => c.unseen).map((c) => [c.who, c.at]))
    for (const look of run ? looksOf(run.def) : []) preloadLook(look)
    this.extras?.setThings(run?.def.things ?? [], this.view.materials)
    for (const [who, view] of run ? this.npcs : []) {
      if (run!.def.cast.some((c) => c.who === who)) continue
      this.view.scene.remove(view.object)
      view.dispose()
      this.npcs.delete(who)
    }
    for (const { who, at, unseen } of run?.def.cast ?? []) if (!unseen && !this.npcs.has(who)) this.npcs.set(who, this.stand(who, at))
    for (const { character, at } of session.chapter.npcs) this.npcs.set(character, this.stand(character, at))
    for (const { id, character, at } of session.enemies) this.enemies.set(id, this.stand(character, at))
    for (const i of session.tour.visited) this.view.markVisited(i)
  }

  /** 手機的影子不是每格重畫，會動的人只留腳下那一塊陰影。 */
  private person(def: CharacterDef, silhouette = false): CharacterView {
    const view = characterView(def, silhouette)
    if (this.stage.phone) view.object.traverse((o) => { o.castShadow = false })
    return view
  }

  /** 讓一個人物站上地圖的某一格。 */
  private stand(character: string, at: Pt): CharacterView {
    const view = this.person(CHARACTERS[character])
    view.light = this.view.peopleLight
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
    if (!run) { this.focus.y += 0.6; return }
    this.dress(this.player, run.hero)
    // 對練與站樁時，竹竿拿在手上
    if ((run.drill || run.meter !== null) && run.hero.pose === 'stand') this.player.stance = 'idle'
    for (const [who, view] of this.npcs) {
      const actor: Actor | undefined = run.cast.get(who)
      view.object.visible = !!actor
      if (!actor) continue
      this.put(view, actor.walker, alpha)
      this.dress(view, actor)
    }
    this.extras!.update(this.time, run)
    this.light(run)
    this.view.windows = run.homeLit
    if (run.view === this.viewed) return
    this.viewed = run.view
    this.stage.direct(run.view && this.aim(run.view))
  }

  /** 劇情寫的鏡頭換成世界座標。 */
  private aim({ look, ...rest }: CameraView, seconds = rest.seconds): Direction {
    return { ...rest, seconds, look: look && this.spot(look) }
  }

  /** 提著燈籠的人照亮四周。 */
  private light(run: ActRun): void {
    const holder = [run.hero, ...run.cast.values()].find((a) => a.lamp)
    const view = holder && (holder === run.hero ? this.player : this.npcs.get(holder.who))
    const at = view ? view.lampAt(new THREE.Vector3()) : null
    // 照路時燈往後提，亮的是整段石階
    if (at && run.ring?.aside) at.lerp(new THREE.Vector3(run.ring.x, this.map.heightAt(run.ring.x, run.ring.z) + 2.6, run.ring.z + 1.2), 0.8)
    this.view.setLantern(at, run.ring?.r ?? 3)
  }

  private dress(view: CharacterView, { angle, pose, lamp, lampUp, lampBack, sway, waving, look }: Actor): void {
    view.wear(look)
    view.waving = waving
    view.face(angle)
    view.stance = BODY[pose]
    view.setLamp({ lit: lamp, up: lampUp, back: lampBack, sway }, 1 / 60)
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

  /** 就地比武：兩個人站在原地，只套上動作。 */
  placeDuel(run: ActRun, foe: string, scene: BattleScene): void {
    for (const [side, who, view] of [['hero', run.hero.who, this.player], ['enemy', foe, this.npcs.get(foe)!]] as const) {
      const { walker } = run.actor(who)
      const pose = scene.pose(side)
      view.wear(run.actor(who).look)
      this.put(view, walker, 1)
      view.object.position.x += side === 'hero' ? pose.x : -pose.x
      view.face(side === 'hero' ? Math.PI / 2 : -Math.PI / 2)
      view.stance = pose.stance
      view.glow(pose.flash)
    }
  }

  /** 打中的地方：身體中間在畫面上的位置。 */
  bodyOf(who: string): ScreenPoint {
    const view = this.npcs.get(who)
    const id = view ? who : this.playing
    return this.above((view ?? this.player).object.position, id, -CHARACTERS[id].appearance.size[1] / 2)
  }

  closeUp(amount: number): void {
    this.stage.closeUp(amount)
  }

  jolt(power: number): void {
    this.stage.jolt(power)
  }

  endDuel(): void {
    this.stage.closeUp(0)
    for (const view of [this.player, ...this.npcs.values()]) view.glow(0)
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

  /** 面板讓出畫面的這一段：主角與身邊的人要整個露在裡面。null 是沒有面板。 */
  keepWithin(room: Room | null): void {
    if (!this.extras) return
    const feet = this.player.object.position
    const near = [...this.npcs].filter(([, v]) => v.object.visible && v.object.position.distanceTo(feet) < TOGETHER)
    this.stage.keepWithin(room, [[this.playing, this.player] as const, ...near].map(([who, v]) => ({ feet: v.object.position, head: v.object.position.clone().setY(v.object.position.y + CHARACTERS[who].appearance.size[1]) })))
  }

  /** 每次繪製前推進動畫與鏡頭。talking 是正在說話的人物。 */
  update(dt: number, talking: string | null): void {
    this.time += dt
    this.stage.follow(this.focus, dt)
    this.view.clearView(this.stage.camera, this.player.object.position, CHARACTERS[this.playing].appearance.size[1], dt)
    this.player.update(dt, this.time, talking === this.playing)
    for (const [id, npc] of this.npcs) npc.update(dt, this.time, id === talking)
    for (const enemy of this.enemies.values()) enemy.update(dt, this.time, false)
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

  /** 照關卡走時，某個人的頭頂；主角也可以。人不在場上就放在主角頭上。 */
  aboveActor(who: string): ScreenPoint {
    const view = this.npcs.get(who)
    // 只聽得到聲音的人：字浮在他站的地方
    const voice = !view && this.extras ? this.hidden.get(who) : undefined
    if (voice) return this.above(this.spot(voice), who, 0.35)
    return this.above((view ?? this.player).object.position, view ? who : this.playing, 0.35)
  }

  /** 從主角往畫面上這一點走的方向；點在腳邊回傳 null。 */
  heading(x: number, y: number): { x: number; z: number } | null {
    const feet = this.player.object.position
    this.point(x, y)
    const at = this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -feet.y), new THREE.Vector3())
    if (!at) return null
    const [dx, dz] = [at.x - feet.x, at.z - feet.z]
    const far = Math.hypot(dx, dz)
    return far < 0.4 ? null : { x: dx / far, z: dz / far }
  }

  private point(x: number, y: number): void {
    this.raycaster.setFromCamera(new THREE.Vector2((x / this.stage.width) * 2 - 1, 1 - (y / this.stage.height) * 2), this.stage.camera)
  }

  private above(feet: THREE.Vector3, character: string, gap: number): ScreenPoint {
    const p = feet.clone()
    p.y += CHARACTERS[character].appearance.size[1] + gap
    p.project(this.stage.camera)
    return { x: ((p.x + 1) / 2) * this.stage.width, y: ((1 - p.y) / 2) * this.stage.height }
  }

  /** 畫面上這一點是哪一格，以及是否點在某個 NPC 身上；沒點到地面回傳 null。 */
  pick(x: number, y: number): { at: Pt; npc: string | null } | null {
    this.point(x, y)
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

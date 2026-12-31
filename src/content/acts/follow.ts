import type { ActFloor, Activity, Controls } from './activity.ts'
import type { Actor } from './actor.ts'
import { Track } from './track.ts'
import type { Step, Stop } from './types.ts'
import { inZone } from './zone.ts'

type FollowStep = Extract<Step, { do: 'follow' }>

/** 停燈的節奏與大小，單位是秒與格。 */
export const LANTERN = {
  /** 平常的光圈、舉起來的光圈。 */
  near: 3, wide: 6,
  /** 停下來先頓一下，玩家看得到燈要舉起來了。 */
  pause: 0.5,
  /** 舉著的時間，從開始變大算起。 */
  raised: 2.5,
  /** 光圈變大要花的時間；全開以後才判定。 */
  grow: 0.35,
  /** 圈裡動了這麼久才算被看見，讓玩家來得及放開按鍵。 */
  grace: 0.15,
  /** 被看見幾次以後，這個停點不再放大。 */
  mercy: 2,
} as const
/** 帶路的人走多快。比主角慢，主角才跟得上、也才需要忍住不超過。 */
const PACE = 3.2
/** 離她這麼近就停住；再遠一點開始放慢，不會走走停停。 */
const CLOSE = 2
const EASE = 3.4
/** 沿路相隔這麼遠她就停下來等，等到剩這麼遠才走。 */
const FAR = 16
const NEAR_AGAIN = 10
/** 被看見時，她退到他前面幾格。 */
const RESTART_GAP = 6
const BLACKOUT = 0.5
/** 站在石階上這麼久，她把燈晃一下。 */
const SWAY = 5
/** 站著不動這麼久，她咳一聲。 */
const COUGH = 20

/** 跟著一個提燈的人走：停燈、照路、太近、太遠、往回走。 */
export class Follow implements Activity {
  private readonly run: ActFloor
  private readonly step: FollowStep
  private readonly leader: Actor
  private readonly track: Track
  private readonly stops: { stop: Stop; s: number; seen: number; stairs: { from: number; to: number } | null }[]
  /** 帶路的人走了幾格、下一個停點、在停點待了幾秒。 */
  private s: number
  private next = 0
  private held = 0
  private clock = 0
  private moving = 0
  private idle = 0
  private onStairs = 0
  private halfSaid = false
  private caught = 0
  private blackout = 0
  private waiting: 'far' | 'back' | null = null
  /** 主角走到過最遠與往回走之後最近的地方，用來看出他在往回走。 */
  private front: number
  private low = 0

  constructor(run: ActFloor, step: FollowStep) {
    this.run = run
    this.step = step
    this.leader = run.actor(step.who)
    this.track = new Track(run.map, step.route)
    this.stops = step.stops.map((stop) => {
      const s = this.track.near(stop.at[0] + 0.5, stop.at[1] + 0.5)
      return { stop, s, seen: 0, stairs: stop.kind === 'stairs' ? this.track.stairsBefore(s) : null }
    })
    this.s = this.track.near(this.leader.x, this.leader.z)
    this.front = this.heroAt()
  }

  private heroAt(): number {
    return this.track.near(this.run.hero.x, this.run.hero.z)
  }

  update(dt: number, controls: Controls): boolean {
    const { run, step } = this
    this.clock += dt
    if (this.blackout > 0) return this.restart(dt)
    this.lead(dt)
    if (this.clock >= (step.handover ?? 0)) this.steer(dt, controls)
    this.watch(dt)
    this.glow()
    if (!inZone(step.until, run.hero.x, run.hero.z)) return false
    run.ring = null
    run.tell(null)
    return true
  }

  // ── 帶路的人 ──

  private lead(dt: number): void {
    const { run, leader, track } = this
    const at = this.stops[this.next]
    const hero = this.heroAt()
    if (at && this.s >= at.s) {
      if (this.held === 0 && at.stop.kind === 'lantern' && at.stop.hint) run.tell(at.stop.hint)
      this.held += dt
      if (at.stop.kind === 'lantern') {
        leader.lampUp = this.held >= LANTERN.pause && at.seen < LANTERN.mercy
        if (this.held >= LANTERN.pause + LANTERN.raised) this.leave()
      } else this.lightStairs(dt, hero)
      leader.walker.hold()
      return
    }
    this.wait(hero)
    if (this.waiting) { leader.walker.hold(); return }
    this.s = Math.min(track.length, at?.s ?? track.length, this.s + PACE * dt)
    const { x, z } = track.at(this.s)
    Object.assign(leader.walker, { prevX: leader.x, prevZ: leader.z, x, z })
    leader.walker.moving = this.s < track.length
    leader.faceForward()
  }

  private leave(): void {
    this.next++
    this.held = this.onStairs = 0
    this.halfSaid = false
    this.leader.lampBack = this.leader.lampUp = false
    this.run.tell(null)
  }

  /** 站在石階底下，等他踏下最後一階。 */
  private lightStairs(dt: number, hero: number): void {
    const { run, leader } = this
    const { stairs, stop } = this.stops[this.next]
    leader.lampBack = true
    if (!stairs || hero >= stairs.to) { this.leave(); return }
    if (hero < stairs.from) return
    if (!this.halfSaid && hero >= (stairs.from + stairs.to) / 2) {
      this.halfSaid = true
      if (stop.kind === 'stairs' && stop.half) run.float(run.hero.who, stop.half)
    }
    this.onStairs += dt
    if (this.onStairs >= SWAY) {
      this.onStairs = 0
      leader.sway++
    }
  }

  /** 太遠就停下來整理籃子；往回走就停下來等。 */
  private wait(hero: number): void {
    const { run, step } = this
    const gap = this.s - hero
    if (this.waiting === 'back') {
      this.low = Math.min(this.low, hero)
      if (hero > this.low + 0.8) { this.waiting = null; this.front = hero }
    } else if (hero < this.front - 3) {
      this.waiting = 'back'
      this.low = hero
      run.float(run.hero.who, step.says.back)
    } else if (gap >= FAR) this.waiting = 'far'
    else if (gap <= NEAR_AGAIN) this.waiting = null
    this.front = Math.max(this.front, hero)
  }

  // ── 玩家 ──

  private steer(dt: number, controls: Controls): void {
    const { run, leader, step } = this
    const gap = leader.distanceTo(run.hero.x, run.hero.z)
    run.drive(dt, controls, {
      pace: gap < EASE ? PACE : undefined,
      block: (x, z, fromX, fromZ) => {
        const now = leader.distanceTo(x, z)
        const ahead = this.track.near(x, z) - this.s
        if (now >= leader.distanceTo(fromX, fromZ) && ahead <= this.track.near(fromX, fromZ) - this.s) return null
        if (ahead > 0) return step.says.ahead
        return now < CLOSE ? step.says.close : null
      },
    })
    // 被擋在她身後、腳還在往前踩，也算在動；不然一路按著往前就過關了
    const moving = run.hero.walker.moving || controls.dir !== null
    this.moving = moving ? this.moving + dt : 0
    this.idle = moving ? 0 : this.idle + dt
    if (this.idle < COUGH) return
    this.idle = 0
    run.sounds.push('cough')
    run.float(step.who, '（咳了一聲。）')
  }

  /** 光圈目前多大；hot 是全開、正在判定。 */
  private light(): { r: number; hot: boolean; warn: boolean } {
    const at = this.stops[this.next]
    const stopped = at && this.s >= at.s && at.stop.kind === 'lantern' && at.seen < LANTERN.mercy
    if (!stopped) return { r: LANTERN.near, hot: false, warn: false }
    const grown = Math.min(1, Math.max(0, (this.held - LANTERN.pause) / LANTERN.grow))
    return { r: LANTERN.near + (LANTERN.wide - LANTERN.near) * grown, hot: grown === 1, warn: grown < 1 }
  }

  private watch(dt: number): void {
    const { run, leader } = this
    const { r, hot } = this.light()
    if (!hot || this.moving < LANTERN.grace + dt || leader.distanceTo(run.hero.x, run.hero.z) > r) return
    this.stops[this.next].seen++
    this.blackout = BLACKOUT
    run.hush()
    run.dark = 1
    run.sounds.push('caught')
  }

  private glow(): void {
    const { r, hot, warn } = this.light()
    const { run, leader } = this
    const stairs = this.stops[this.next]?.stairs
    // 照路的燈往後提，亮的是石階；這一圈不判定
    const back = leader.lampBack && stairs ? this.track.at((stairs.from + stairs.to) / 2) : null
    run.ring = back ? { ...back, r: LANTERN.wide - 2, hot: false, aside: true } : { x: leader.x, z: leader.z, r, hot, ...(warn ? { next: LANTERN.wide } : {}) }
  }

  /** 畫面暗半秒：他退回去，她也退到他前面，再走一次。 */
  private restart(dt: number): boolean {
    const { run, leader, step } = this
    this.blackout -= dt
    if (this.blackout > 0) return false
    const at = this.stops[this.next]
    const [x, z] = (at.stop as Extract<Stop, { kind: 'lantern' }>).back
    run.hero.jump(x + 0.5, z + 0.5)
    this.s = Math.min(at.s - 0.5, this.heroAt() + RESTART_GAP)
    const spot = this.track.at(this.s)
    leader.jump(spot.x, spot.z)
    run.hero.lookAt(spot.x, spot.z)
    this.held = this.moving = this.idle = 0
    this.waiting = null
    this.front = this.heroAt()
    leader.lampUp = false
    run.tell(null)
    run.dark = 0
    run.float(run.hero.who, step.says.seen[Math.min(this.caught++, step.says.seen.length - 1)])
    this.glow()
    return false
  }
}

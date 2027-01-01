import { GameMap, MAPS, type Pt } from '../maps/index.ts'
import type { ActFloor, Activity, Breath, Choosing, Controls, DrillPanel, DriveOptions, Float, Hint, Mark, Pour, Prompt, Ring, Tally } from './activity.ts'
import { Actor } from './actor.ts'
import { Drill } from './drill.ts'
import { linesFor, meets } from './flags.ts'
import { Follow } from './follow.ts'
import { Points } from './points.ts'
import { Race } from './race.ts'
import { Breathe, Choose, Count, press, Scrub, stance } from './simple.ts'
import type { ActDef, CameraView, Fence, Flags, Note, Passage, PictureDef, Step } from './types.ts'
import { inZone } from './zone.ts'

/** 要由畫面那邊接手的事；做完呼叫 resume()。 */
export type Request =
  | { ask: 'say'; passage: Passage }
  | { ask: 'picture'; picture: PictureDef }
  /** 和場上的這個人比武，打完呼叫 settle()。 */
  | { ask: 'duel'; foe: string; match?: string }
  /** 這一關結束。 */
  | { ask: 'next' }

/** nested 是某一步中途插進來的，做完要回到那一步，不是換下一步。 */
interface Frame { steps: Step[]; i: number; activity: Activity | null; nested?: boolean }

const HALT: Controls = { dir: null, run: false, press: false, hold: false, choice: null }
/** 走路時和別人至少隔這麼遠，不會穿過去。 */
const ELBOW = 0.75
/** 同一句浮字至少隔這麼久才再說一次。 */
const NAG = 3.2
/** 跑過來的人從幾步外出現，剛好在畫面外。 */
const AFAR = 17
/** 「走了三步」是幾格。 */
const THREE_STEPS = 2
/** 提示亮了這麼久還沒照做，再亮一次。 */
const REMIND = 2

/** 浮字停多久：兩秒，長的句子多一點。 */
export const floatTime = (text: string): number => Math.max(2, 0.9 + text.length * 0.16)
/** 這一關會用到的造型，進場時先載好，換的時候才不會空一格。 */
export const looksOf = (def: ActDef): string[] => [...new Set([...JSON.stringify(def).matchAll(/"look":"(\w+)"/g)].map((m) => m[1]))]
/** 這一關會攤開的紙與過場圖（public/props/ 底下），進場時先載好，才不會先看到字浮在黑底上。 */
export const imagesOf = (def: ActDef): string[] => {
  const found = new Set<string>()
  JSON.parse(JSON.stringify(def), (_, v) => {
    if (typeof v?.image === 'string') found.add(`${v.do === 'card' ? 'field' : 'paper'}/${v.image}`)
    return v
  })
  return [...found]
}
/** 拿到隨身的東西，記成這個旗標。 */
export const keepsakeFlag = (id: string): string => `got_${id}`

/**
 * 正在玩的一關：照順序做每一件事，記住人在哪、目標是什麼。
 * 只有規則，不碰畫面，所以整關可以在 Node 裡從頭跑到尾。
 */
export class ActRun implements ActFloor {
  readonly def: ActDef
  readonly map: GameMap
  readonly flags: Flags
  readonly hero: Actor
  readonly cast = new Map<string, Actor>()
  /** 還沒到場的人。 */
  private readonly wings = new Map<string, Actor>()
  /** 看得到的小物。 */
  readonly things: Set<string>
  goal = ''
  /** 等著畫面那邊接手的事。這時整關停住。 */
  request: Request | null = null
  /** 上一格玩家能不能自己走。 */
  free = false
  floats: Float[] = []
  hint: Hint | null = null
  prompt: Prompt | null = null
  marks: Mark[] = []
  ring: Ring | null = null
  drill: DrillPanel | null = null
  pour: Pour | null = null
  /** 正翻開給玩家看的冊子。 */
  page: { image: string; aside: string } | null = null
  breath: Breath | null = null
  choosing: Choosing | null = null
  tally: Tally | null = null
  notes: Note[] = []
  /** 中途記下的旗標，存檔用。 */
  kept: Flags | null = null
  /** 蓋滿畫面的過場圖。 */
  card: { image: string; text: string } | null = null
  meter: number | null = null
  dark = 0
  view: CameraView | null = null
  /** 主角家的窗亮著。 */
  homeLit: boolean
  readonly sounds: string[] = []
  /** 剛拿到的隨身東西，等畫面報出來。 */
  readonly gained: string[] = []

  private readonly speed: { walk: number; run: number }
  private readonly frames: Frame[]
  private fences: Fence[] = []
  private waiting: Float[] = []
  private later: { left: number; run: () => void; chat?: boolean }[] = []
  private readonly nagged = new Map<string, number>()
  /** 目前的提示要怎麼收：走幾格、跑幾格，或還剩幾秒。 */
  private lesson: { until: 'walk' | 'run' | 'time'; left: number; shown: number } | null = null
  private toldNoRun = false
  /** 正從哪一邊繞過誰。 */
  private dodge: { who: string; side: number; at: number } | null = null
  private clock = 0

  /** before 是緊接著的上一關，主角與還在場上的人留在原地。 */
  constructor(def: ActDef, flags: Flags, speed: { walk: number; run: number }, before?: ActRun) {
    this.def = def
    this.flags = { ...flags }
    this.speed = speed
    this.map = before?.map ?? new GameMap(MAPS[def.map])
    this.hero = before?.hero ?? new Actor(this.map, def.hero)
    for (const stand of def.cast) (stand.away ? this.wings : this.cast).set(stand.who, before?.cast.get(stand.who) ?? new Actor(this.map, stand))
    this.things = new Set((def.things ?? []).filter((t) => !t.hidden).map((t) => t.id))
    this.goal = before?.goal ?? ''
    this.homeLit = !def.dark
    this.notes = before?.notes ?? []
    this.floats = before?.floats ?? []
    this.view = before?.view ?? null
    this.frames = [{ steps: def.steps, i: 0, activity: null }]
    // 開頭的目標、站位馬上生效，亮起來就是對的樣子
    this.advance()
  }

  actor(who: string): Actor {
    return who === this.hero.who ? this.hero : (this.cast.get(who) ?? this.wings.get(who))!
  }

  update(dt: number, controls: Controls = HALT): void {
    this.free = false
    if (this.request) return
    this.clock += dt
    this.prompt = null
    this.hero.walker.hold()
    for (const actor of this.cast.values()) actor.update(dt)
    this.speak(dt)
    this.teach(dt)
    const frame = this.frames.at(-1)!
    if (frame.activity) {
      if (!frame.activity.update(dt, controls)) return
      frame.activity = null
      // 最後一刻插進來的步驟要先做完
      if (this.frames.at(-1) !== frame) { frame.i++; return }
      this.prompt = null
      frame.i++
    }
    this.advance()
  }

  /** 對白、畫面、戰鬥做完了，接著下一件事。 */
  resume(): void {
    this.request = null
    this.frames.at(-1)!.i++
    this.advance()
  }

  /** 比武打完：記下輸贏，接著下一件事。 */
  settle(won: boolean): void {
    const frame = this.frames.at(-1)!
    const step = frame.steps[frame.i]
    if (step.do === 'duel') Object.assign(this.flags, won ? step.won : step.lost)
    this.resume()
  }

  /** 只讓浮字往下走，比武時用。 */
  chat(dt: number): void {
    this.speak(dt)
  }

  /** 全部停住，畫面不再內插。 */
  hold(): void {
    this.free = false
    for (const actor of [this.hero, ...this.cast.values()]) actor.walker.hold()
  }

  /** 玩家點了地上的一點：點到可以做事的地方，就走過去做。現在不能走、或走不到，回傳 false。 */
  tap(x: number, z: number): boolean {
    if (!this.free) return false
    const { activity } = this.frames.at(-1)!
    const at: Pt = (activity instanceof Points && activity.tap(x, z)) || [Math.floor(x), Math.floor(z)]
    return this.walkTo(at)
  }

  /** 找路時繞過站著的人，不然會一直走到他面前停住。目的地就是那個人時不繞。 */
  walkTo(at: Pt): boolean {
    const { map, hero } = this
    const held = [...this.cast.values()].map((a) => a.walker.cell).filter(([x, z]) => (x !== at[0] || z !== at[1]) && map.walkable(x, z)).map(([x, z]) => map.idx(x, z))
    for (const i of held) map.solid[i] = true
    const found = hero.walker.goTo(at)
    for (const i of held) map.solid[i] = false
    return found || hero.walker.goTo(at)
  }

  // ── 給步驟用的 ──

  float(who: string, text: string, big = false): void {
    const last = this.nagged.get(text)
    if (!big && last !== undefined && this.clock - last < NAG) return
    this.nagged.set(text, this.clock)
    const next = { who, text, left: big ? 1.1 : floatTime(text), big }
    if (big) this.floats = [...this.floats.filter((f) => f.who !== who), next]
    else this.waiting.push(next)
    this.release()
  }

  hush(): void {
    this.floats = []
    this.waiting = []
    this.nagged.clear()
  }

  show(...things: string[]): void {
    for (const id of things) this.things.add(id)
  }

  drive(dt: number, { dir, run }: Controls, { pace, block }: DriveOptions = {}): void {
    const { walker } = this.hero
    const { x: fromX, z: fromZ } = walker
    this.free = true
    if (run && !this.def.run && this.def.noRun && !this.toldNoRun && (dir || walker.following)) {
      this.toldNoRun = true
      this.float(this.hero.who, this.def.noRun)
    }
    walker.update(dt, dir, pace !== undefined ? Math.min(pace, this.speed.walk) : run && this.def.run ? this.speed.run : this.speed.walk)
    if (!walker.moving) return
    // 蹲著的人一走就站起來
    this.hero.pose = 'stand'
    const no = block?.(walker.x, walker.z, fromX, fromZ)
    const fence = this.fences.find(({ zone, keep }) => inZone(zone, walker.x, walker.z) !== !!keep && inZone(zone, fromX, fromZ) === !!keep)
    if (no) this.float(this.hero.who, no)
    else if (fence) this.float(fence.who, fence.text)
    this.hero.faceForward()
    const met = no || fence ? null : this.bumped()
    if (no || fence || (met && !(dir && this.slip(met, dir, fromX, fromZ, block)))) this.stepBack()
    else if (this.lesson && this.lesson.until !== 'time' && (this.lesson.until === 'walk' || (run && this.def.run))) this.lesson.left -= Math.hypot(walker.x - fromX, walker.z - fromZ)
  }

  tell(text: string | null, touch?: string): void {
    this.hint = text === null ? null : { text, touch, flash: 0 }
    this.lesson = null
  }

  perform(steps: Step[]): void {
    if (!steps.length) return
    this.frames.push({ steps, i: 0, activity: null, nested: true })
    this.advance()
  }

  // ── 進行 ──

  /** 一直做到需要等的那一件。 */
  private advance(): void {
    while (!this.request) {
      const frame = this.frames.at(-1)!
      if (frame.i < frame.steps.length) {
        const depth = this.frames.length
        frame.activity = this.begin(frame.steps[frame.i])
        if (frame.activity || this.request) return
        // 分岔會多疊一層，回來時才輪到下一件
        if (this.frames.length === depth) frame.i++
      } else if (this.frames.length > 1) {
        this.frames.pop()
        if (frame.nested) {
          if (this.frames.at(-1)!.activity) return
        } else this.frames.at(-1)!.i++
      } else this.request = { ask: 'next' }
    }
  }

  /** 開始做一件事；馬上做完的回傳 null。 */
  private begin(step: Step): Activity | null {
    switch (step.do) {
      case 'goal':
        this.goal = step.text
        return null
      case 'flag':
        Object.assign(this.flags, step.set)
        return null
      case 'say': return this.say(step.passage)
      case 'wait': {
        let left = step.seconds
        return { update: (dt) => (left -= dt) <= 1e-9 }
      }
      case 'thing':
        this.show(...(step.show ?? []))
        for (const id of step.hide ?? []) this.things.delete(id)
        return null
      case 'move': return this.move(step)
      case 'put': {
        const actor = this.actor(step.who)
        if (this.wings.delete(step.who)) this.cast.set(step.who, actor)
        actor.jump(step.at[0] + 0.5, step.at[1] + 0.5)
        if (step.face) actor.turn(step.face)
        if (step.lamp !== undefined) actor.lamp = step.lamp
        return null
      }
      case 'look': {
        const actor = this.actor(step.who)
        actor.look = step.look
        if (step.lamp !== undefined) actor.lamp = step.lamp
        return null
      }
      case 'pose': {
        const actor = this.actor(step.who)
        actor.pose = step.pose
        if (step.face) actor.turn(step.face)
        return null
      }
      case 'reach':
        return { update: (dt, controls) => { this.drive(dt, controls); return inZone(step.zone, this.hero.x, this.hero.z) } }
      case 'when': {
        const steps = meets(this.flags, step.is) ? step.then : step.else
        if (steps?.length) this.frames.push({ steps, i: 0, activity: null })
        return null
      }
      case 'float':
        this.soon(step.after, () => this.float(step.who, step.text))
        return null
      case 'chat': {
        this.later = this.later.filter((l) => !l.chat)
        let left = 0
        for (const [who, text] of step.lines) {
          this.later.push({ left, chat: true, run: () => this.float(who, text) })
          left += floatTime(text)
        }
        return null
      }
      case 'hint':
        this.soon(step.after, () => {
          this.hint = { text: step.text, touch: step.touch, stick: step.stick, flash: 0 }
          this.lesson = typeof step.until === 'number' ? { until: 'time', left: step.until, shown: 0 } : { until: step.until, left: THREE_STEPS, shown: 0 }
        })
        return null
      case 'page':
        this.page = step.image ? { image: step.image, aside: step.aside ?? '' } : null
        return null
      case 'card':
        this.card = step.image ? { image: step.image, text: step.text ?? '' } : null
        return null
      case 'fence':
        this.fences = step.fences
        return null
      case 'notes':
        this.notes = step.notes
        return null
      case 'keep':
        this.kept = { ...this.flags }
        return null
      case 'choose': return new Choose(this, step)
      case 'scrub': return new Scrub(this, step)
      case 'come': return this.come(step)
      case 'gain':
        this.flags[keepsakeFlag(step.keepsake)] = '有'
        this.gained.push(step.keepsake)
        return null
      case 'camera':
        this.view = step.view
        return null
      case 'home':
        this.homeLit = step.lit
        return null
      case 'sound':
        this.sounds.push(step.id)
        return null
      case 'picture':
        this.request = { ask: 'picture', picture: step.picture }
        return null
      case 'duel':
        this.tell(null)
        this.request = { ask: 'duel', foe: step.foe, match: step.match }
        return null
      case 'points': return new Points(this, step)
      case 'press': return press(this, step)
      case 'stance': return stance(this, step)
      case 'follow': return new Follow(this, step)
      case 'breathe': return new Breathe(this, step)
      case 'count': return new Count(this, step)
      case 'drill': return new Drill(this, step)
      case 'race': return new Race(this, step)
    }
  }

  /** 對白會蓋住浮字，所以等頭上的話說完再開口。 */
  private say(passage: Passage): Activity | null {
    const lines = linesFor(passage.lines, this.flags)
    if (!lines.length) return null
    this.later = this.later.filter((l) => !l.chat)
    const ask = () => { this.floats = []; this.tell(null); this.request = { ask: 'say', passage: { id: passage.id, lines } } }
    if (!this.floats.length && !this.waiting.length) { ask(); return null }
    return { update: () => { if (!this.floats.length && !this.waiting.length) ask(); return false } }
  }

  private move(step: Extract<Step, { do: 'move' }>): Activity | null {
    const actor = this.actor(step.who)
    let there = false
    actor.travel(step.stops, step.speed ?? this.speed.walk, () => {
      there = true
      if (step.face) actor.turn(step.face)
      if (step.leave) this.cast.delete(step.who)
    })
    if (!step.wait && actor !== this.hero) return null
    return { update: (dt) => { if (actor === this.hero) actor.update(dt); return there } }
  }

  /** 從主角走得到、又在畫面外的地方出現，跑過來停在他旁邊。 */
  private come({ who, speed }: Extract<Step, { do: 'come' }>): Activity {
    const { map, hero } = this
    const actor = this.actor(who)
    this.wings.delete(who)
    this.cast.set(who, actor)
    const [hx, hz] = hero.walker.cell
    // 一圈一圈往外找，記住每一格離主角幾步
    const far = new Map<number, number>([[map.idx(hx, hz), 0]])
    const line: Pt[] = [[hx, hz]]
    let from: Pt = [hx, hz]
    for (const [x, z] of line) {
      const d = far.get(map.idx(x, z))!
      if (d > AFAR) break
      from = [x, z]
      for (const to of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]] as Pt[]) {
        if (!map.walkable(...to) || far.has(map.idx(...to)) || Math.abs(map.heightAt(to[0] + 0.5, to[1] + 0.5) - map.heightAt(x + 0.5, z + 0.5)) > 1.1) continue
        far.set(map.idx(...to), d + 1)
        line.push(to)
      }
    }
    // 停在左右兩邊：從後面跑來的停在正後方，整個人會被主角擋住。兩邊都站不了才停在面前
    const sides = ([[hx - 2, hz], [hx + 2, hz]] as Pt[]).filter(([x, z]) => far.has(map.idx(x, z)) && ![...this.cast.values()].some((a) => a !== actor && a.distanceTo(x + 0.5, z + 0.5) < 1))
    const beside = sides.sort(([a], [b]) => Math.abs(a - from[0]) - Math.abs(b - from[0]))[0]
    actor.jump(from[0] + 0.5, from[1] + 0.5)
    actor.travel([beside ?? [hx, hz]], speed)
    return {
      update: () => {
        if (actor.travelling && (beside || actor.distanceTo(hero.x, hero.z) > 1.7)) return false
        actor.jump(actor.x, actor.z)
        actor.lookAt(hero.x, hero.z)
        hero.lookAt(actor.x, actor.z)
        return true
      },
    }
  }

  /** 幾秒後才做；沒寫就馬上做。 */
  private soon(after: number | undefined, run: () => void): void {
    if (after) this.later.push({ left: after, run })
    else run()
  }

  /** 浮字一句一句出來；同一個人上一句說完才說下一句。 */
  private speak(dt: number): void {
    for (const next of this.later) next.left -= dt
    for (const next of this.later.filter((l) => l.left <= 0)) {
      this.later.splice(this.later.indexOf(next), 1)
      next.run()
    }
    for (const f of this.floats) f.left -= dt
    this.floats = this.floats.filter((f) => f.left > 0)
    this.release()
  }

  private release(): void {
    this.waiting = this.waiting.filter((f) => {
      if (this.floats.some((on) => on.who === f.who)) return true
      this.floats = [...this.floats, f]
      return false
    })
  }

  /** 提示照做了就收；一直沒照做就再亮一次。 */
  private teach(dt: number): void {
    const { lesson, hint } = this
    if (!lesson || !hint) return
    lesson.shown += dt
    if (lesson.until === 'time') lesson.left -= dt
    else if (lesson.shown >= REMIND) {
      lesson.shown = 0
      this.hint = { ...hint, flash: hint.flash + 1 }
    }
    if (lesson.left <= 0) this.hint = this.lesson = null
  }

  /** 這一格撞到誰。離開時不擋，否則會黏住。 */
  private bumped(): Actor | null {
    const { x, z, prevX, prevZ } = this.hero.walker
    return [...this.cast.values()].find((a) => a.distanceTo(x, z) < ELBOW && a.distanceTo(x, z) < a.distanceTo(prevX, prevZ)) ?? null
  }

  /** 搖桿和方向鍵不會自己找路：頂到人時貼著他繞過去，不能停在原地。繞不過去回傳 false。 */
  private slip(met: Actor, dir: { x: number; z: number }, fromX: number, fromZ: number, block: DriveOptions['block']): boolean {
    const { walker } = this.hero
    const step = Math.hypot(walker.x - fromX, walker.z - fromZ)
    const far = met.distanceTo(fromX, fromZ) || 1
    const [ax, az] = [(fromX - met.walker.x) / far, (fromZ - met.walker.z) / far]
    // 繞同一個人時不換邊，除非那一邊過不去；不然會來回抖
    const same = this.dodge?.who === met.who && this.clock - this.dodge.at < 0.3 ? this.dodge.side : 0
    const first = same || (-az * dir.x + ax * dir.z >= 0 ? 1 : -1)
    for (const side of [first, -first]) {
      const [x, z] = [fromX - az * side * step, fromZ + ax * side * step]
      if (!walker.fits(x, z) || block?.(x, z, fromX, fromZ)) continue
      if (this.fences.some(({ zone, keep }) => inZone(zone, x, z) !== !!keep && inZone(zone, fromX, fromZ) === !!keep)) continue
      if ([...this.cast.values()].some((a) => a !== met && a.distanceTo(x, z) < ELBOW && a.distanceTo(x, z) < a.distanceTo(fromX, fromZ))) continue
      walker.x = x
      walker.z = z
      this.dodge = { who: met.who, side, at: this.clock }
      return true
    }
    return false
  }

  /** 退回這一格之前的位置，也不再往點過的地方走。 */
  private stepBack(): void {
    const { walker } = this.hero
    walker.stop()
    walker.x = walker.prevX
    walker.z = walker.prevZ
    walker.moving = false
  }
}

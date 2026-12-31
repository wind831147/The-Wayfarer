import type { HeroState } from '../battle/index.ts'
import { CHARACTERS, Progress } from '../characters/index.ts'
import { findPath, type Pt, Walker } from '../content/maps/index.ts'
import { type Flags, type ActDef, ActRun } from '../content/acts/index.ts'
import { buildChapterMap, type ChapterDef, CHAPTERS, type EnemyPlacement, enemyTouched, StoryDirector, type StoryTrigger, Tour } from '../content/story/index.ts'
import { rollDrops } from '../items/index.ts'
import { SAVE_VERSION, type SaveData } from '../save/index.ts'

export const HERO = CHARACTERS.hero

/** 打贏一場得到的東西。只有事實，要怎麼說由戰鬥場面決定。 */
export interface Spoils {
  exp: number
  /** 掉落的裝備或道具 id。 */
  loot: string[]
  /** 升了幾級、新學會的招式 id。 */
  levels: number
  learned: string[]
  /** 打倒的是頭目，出口因此開啟。 */
  opened: boolean
}

/**
 * 這一輪的進度：在哪一章、站在哪、誰還在、看過什麼、身上有什麼。
 * 存檔要記的都在這裡；不碰畫面、介面與輸入，可以直接在 Node 測試。
 */
export class Session {
  /** 目前是 CHAPTERS 的第幾章。 */
  index = 0
  walker!: Walker
  tour!: Tour
  /** 本章還在場上的敵人。 */
  enemies: EnemyPlacement[] = []
  /** 剛逃離的敵人，走遠之前不會再次開戰。 */
  escaped: EnemyPlacement | null = null
  readonly story = new StoryDirector()
  readonly progress = new Progress(HERO)
  /** 正在玩的一關；沒有分關的章節是 null。 */
  run: ActRun | null = null
  /** 進這一關之前記下的旗標。關中途記的在 run.flags，過關才算數，存檔才會和「從這一關的開頭接著玩」一致。 */
  private flags: Flags = {}
  /** 頭目已被擊退的章節。 */
  private readonly cleared = new Set<string>()

  constructor() {
    this.enter(0)
  }

  get chapter(): ChapterDef {
    return CHAPTERS[this.index]
  }

  /** 仍擋住出口的頭目。 */
  get guard(): EnemyPlacement | null {
    return this.enemies.find((e) => e.id === this.chapter.boss) ?? null
  }

  /** 開戰時帶進場的狀態。道具直接從背包扣。 */
  get heroState(): HeroState {
    const { stats, hp, skills, inventory } = this.progress
    return { stats, hp, skills, bag: inventory.bag }
  }

  /** 進入一章。from 是存檔時，從存檔的位置、景點或那一關的開頭接著走；act 指定從哪一關開始。 */
  enter(index: number, from: SaveData | null = null, act = from?.act): void {
    this.index = index
    this.run = null
    const { chapter } = this
    if (chapter.acts) {
      this.enemies = []
      this.escaped = null
      this.enterAct(Math.max(0, chapter.acts.findIndex((a) => a.id === act)))
      return
    }
    const map = buildChapterMap(chapter)
    this.enemies = chapter.enemies.filter((e) => !from?.defeated.includes(e.id) && !(e.id === chapter.boss && this.cleared.has(chapter.id)))
    // 地圖改版後，存檔位置可能變成牆或孤島，這時回到起點
    const at = from && findPath(map, map.recipe.spawn, from.at) ? from.at : map.recipe.spawn
    this.walker = new Walker(map, at)
    // 存檔時若正站在敵人身邊（例如剛逃跑），讀檔後不要立刻開戰
    this.escaped = enemyTouched(this.walker, this.enemies)
    this.tour = new Tour(map)
    map.recipe.waypoints.forEach((w, i) => { if (from?.visited.includes(w.name)) this.tour.visited.add(i) })
  }

  /** 進入本章的第幾關。緊接著上一關的，從上一關的樣子接下去。 */
  private enterAct(index: number): void {
    const def = this.chapter.acts![index]
    const before = def.seamless && this.run?.def.map === def.map ? this.run : undefined
    this.run = new ActRun(def, this.flags, CHARACTERS[def.hero.who].move, before)
    this.walker = this.run.hero.walker
    this.tour = new Tour(this.run.map)
  }

  /** 接下來的一關；已經是最後一關時是 null。 */
  get upcoming(): ActDef | null {
    const { acts } = this.chapter
    return (this.run && acts?.[acts.indexOf(this.run.def) + 1]) ?? null
  }

  /** 這一關結束：記下旗標，進入下一關。 */
  nextAct(): void {
    const { run, upcoming, chapter } = this
    this.flags = { ...run!.flags }
    this.enterAct(chapter.acts!.indexOf(upcoming!))
  }

  /** 套用整份存檔；給 null 則是新的旅程。 */
  restore(data: SaveData | null): void {
    this.progress.restore(data ?? undefined)
    this.story.seen.clear()
    for (const id of data?.seen ?? []) this.story.seen.add(id)
    this.flags = { ...data?.flags }
    this.cleared.clear()
    for (const id of data?.cleared ?? []) this.cleared.add(id)
    this.enter(data ? CHAPTERS.findIndex((c) => c.id === data.chapter) : 0, data)
  }

  /** 現在的存檔內容。 */
  snapshot(): SaveData {
    const { chapter, progress, walker, tour, run } = this
    const { inventory } = progress
    return {
      version: SAVE_VERSION, savedAt: Date.now(), chapter: chapter.id, at: run ? run.def.hero.at : walker.cell,
      level: progress.level, exp: progress.exp, hp: progress.hp,
      gear: inventory.gear, equipped: inventory.equipped, bag: inventory.bag,
      seen: [...this.story.seen], act: run?.def.id ?? null, flags: { ...(run?.kept ?? this.flags) },
      visited: tour.map.recipe.waypoints.filter((_, i) => tour.visited.has(i)).map((w) => w.name),
      defeated: chapter.enemies.filter((e) => !this.enemies.includes(e)).map((e) => e.id),
      cleared: [...this.cleared],
    }
  }

  /** 事情已經發生、劇情卻還沒播完的那一件：播到一半就離開，回來要補播。 */
  owed(): StoryTrigger | null {
    const { chapter, enemies, story, tour } = this
    const happened: StoryTrigger[] = [
      ...tour.map.recipe.waypoints.filter((_, i) => tour.visited.has(i)).map(({ name }) => ({ on: 'waypoint' as const, name })),
      ...chapter.enemies.filter((e) => !enemies.includes(e)).map((e) => ({ on: 'win' as const, enemy: e.id })),
    ]
    return happened.find((trigger) => story.pick(chapter, trigger)) ?? null
  }

  /** 場上的人全部停在原地，畫面不再內插。 */
  hold(): void {
    if (this.run) this.run.hold()
    else this.walker.hold()
  }

  /** 自動行走的下一站：景點 → 其餘敵人 → 頭目 → 出口；受傷時先去休息。 */
  autoTarget(): Pt {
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

  /** 打贏：收下戰利品與經驗，敵人從這一章退場。hp 是打完剩下的體力。 */
  win(enemy: EnemyPlacement, hp: number): Spoils {
    const { progress, chapter } = this
    const foe = CHARACTERS[enemy.character]
    const exp = foe.exp ?? 0
    progress.hp = hp
    const loot = rollDrops(foe, progress.inventory)
    for (const id of loot) progress.inventory.add(id)
    const { levels, learned } = progress.gain(exp)
    const opened = enemy.id === chapter.boss
    if (opened) this.cleared.add(chapter.id)
    this.enemies = this.enemies.filter((e) => e !== enemy)
    return { exp, loot, levels, learned, opened }
  }

  /** 逃跑：帶傷離開，敵人留在原地。 */
  flee(enemy: EnemyPlacement, hp: number): void {
    this.progress.hp = hp
    this.escaped = enemy
  }

  /** 打輸：在最近的休息處醒來，體力全滿。 */
  lose(enemy: EnemyPlacement): void {
    this.walker = new Walker(this.walker.map, this.restNear(enemy.at))
    this.progress.rest()
  }
}

import { imagesOf, keepsakeFlag, type Passage, type PictureDef } from '../content/acts/index.ts'
import { CHAPTERS, type EnemyPlacement, KEEPSAKES, type StoryTrigger } from '../content/story/index.ts'
import { Transcript } from '../content/dialogue/index.ts'
import type { Input, Settings } from '../core/index.ts'
import type { SaveData, SaveStore } from '../save/index.ts'
import type { ActPanel, EndingScreen, Hud, LogDialog, Menu, MoveDialog, PictureView, Sounds, SystemMenu, TitleScreen } from '../ui/index.ts'
import type { Field } from './field.ts'
import { BattleMode } from './modes/battle.ts'
import { DialogueMode } from './modes/dialogue.ts'
import { DuelMode } from './modes/duel.ts'
import { EndingMode } from './modes/ending.ts'
import { ExploreMode } from './modes/explore.ts'
import { ActMode } from './modes/act.ts'
import type { Action, Director, Mode } from './modes/mode.ts'
import { PictureMode } from './modes/picture.ts'
import { TitleMode } from './modes/title.ts'
import type { Session } from './session.ts'

/** 組成遊戲的零件，由 main.ts 建好傳入。 */
export interface Parts {
  session: Session
  field: Field
  hud: Hud
  panel: ActPanel
  picture: PictureView
  input: Input
  menu: Menu
  system: SystemMenu
  title: TitleScreen
  ending: EndingScreen
  sounds: Sounds
  /** null 代表不存檔（開發用網址）。 */
  saves: SaveStore | null
  /** 搬移進度的視窗；不存檔時沒有。 */
  move: MoveDialog | null
  /** 回看說過的話。 */
  log: LogDialog
  /** 開發版才有跳章與自動行走。 */
  dev: boolean
}

/** 現在是哪個場面、怎麼換場面、輸入轉給誰、何時存檔。各場面的內容在 modes/。 */
export class Game implements Director {
  readonly session: Session
  readonly field: Field
  readonly hud: Hud
  readonly settings: Settings
  /** 剛回到標題畫面。 */
  onTitle: () => void = () => {}
  auto = false
  busy = false
  private readonly menu: Menu
  private readonly system: SystemMenu
  private readonly saves: SaveStore | null
  private readonly move: MoveDialog | null
  private readonly log: LogDialog
  private readonly transcript = new Transcript()
  private saveFailed = false
  private readonly title: TitleMode
  private readonly explore: ExploreMode
  private readonly acting: ActMode
  private readonly picture: PictureMode
  private readonly sheets: PictureView
  private readonly dueling: DuelMode
  private readonly ending: EndingMode
  private readonly sounds: Sounds
  private readonly dialogue = new DialogueMode(this)
  private readonly battle = new BattleMode(this)
  private mode: Mode

  constructor({ session, field, hud, panel, picture, input, menu, system, title, ending, sounds, saves, move, log, dev }: Parts) {
    this.session = session
    this.field = field
    this.hud = hud
    this.settings = system.settings
    this.menu = menu
    this.system = system
    this.saves = saves
    this.move = move
    this.log = log
    this.title = new TitleMode(title)
    this.mode = this.explore = new ExploreMode(this, input)
    this.acting = new ActMode(this, input, panel)
    this.picture = new PictureMode(picture)
    this.sheets = picture
    this.dueling = new DuelMode(this, panel)
    this.ending = new EndingMode(ending, () => void this.cut(() => this.showTitle()))
    this.sounds = sounds
    panel.onPress = () => { if (this.steady) this.acting.press() }
    panel.onChoice = (choice) => { if (this.steady) (this.mode === this.dueling ? this.dueling : this.acting).choose(choice) }
    panel.onOption = (i) => { if (this.steady && this.mode === this.acting) this.acting.pick(i) }
    this.bind(input, title, dev)
  }

  /** 按鍵與介面按鈕各做什麼。 */
  private bind(input: Input, title: TitleScreen, dev: boolean): void {
    const { hud, menu, system } = this
    const press = (codes: string[], fn: (e: KeyboardEvent) => void) => { for (const code of codes) input.onPress(code, fn) }
    title.onContinue = () => void this.begin(true)
    title.onNew = () => void this.begin(false)
    title.onSettings = () => system.show(true)
    system.onTitle = () => void this.toTitle()
    menu.onClose = () => this.save()
    if (this.move) {
      const { move } = this
      system.onMove = () => move.show()
      move.onReplace = (data) => this.adopt(() => this.saves!.replace(data))
      move.onSwapBack = () => this.adopt(() => this.saves!.swapBack())
    }

    press(['KeyE', 'Space', 'Enter'], hud.onInteract = () => this.interact())
    press(['KeyI', 'KeyB'], hud.onMenu = () => { if (!this.review()) this.toggleBag() })
    system.onLog = () => this.log.show(this.spoken)
    system.onPicture = (id) => this.review(id)
    press(['KeyA', 'ArrowLeft'], () => this.mode.moveCursor?.(-1))
    press(['KeyD', 'ArrowRight'], () => this.mode.moveCursor?.(1))
    press(['KeyW', 'ArrowUp'], () => this.mode.moveCursor?.(-1, true))
    press(['KeyS', 'ArrowDown'], () => this.mode.moveCursor?.(1, true))
    press(['Escape'], (e) => {
      if (!this.paused && this.mode.cancel && this.mode.cancel() !== false) return
      if (this.can('system')) {
        // 否則瀏覽器會用同一次按鍵把剛打開的視窗關掉
        e.preventDefault()
        this.openSystem()
      }
    })
    hud.onSystem = () => this.openSystem()
    if (!dev) return
    press(['KeyP'], hud.onAuto = () => this.setAuto(!this.auto))
    hud.onChapter = (i) => this.travel(i)
    CHAPTERS.forEach((_, i) => press([`Digit${i + 1}`], () => this.travel(i)))
  }

  /** 背包、選單或搬移進度開著，世界暫停。 */
  private get paused(): boolean {
    return this.menu.open || this.system.open || this.log.open || !!this.move?.open
  }

  /** 現在的場面允不允許這個操作。黑幕中另外看 busy。 */
  private can(action: Action): boolean {
    return !this.paused && this.mode.allows.includes(action)
  }

  setAuto(on: boolean): void {
    if (!this.can('auto')) return
    this.auto = on
    this.explore.halt()
    this.hud.setAuto(on)
  }

  private openSystem(): void {
    if (this.can('system') && !this.busy) this.system.show(false, this.owned.filter((k) => k.picture), this.spoken.length > 0)
  }

  /** 玩家眼中的一關：c1-05、c1-05b、c1-05c 是同一關的前後段。 */
  private get part(): string {
    const { run, chapter } = this.session
    return run ? run.def.id.replace(/[a-z]$/, '') : chapter.id
  }

  private get spoken() {
    return this.transcript.of(this.part)
  }

  heard(speaker: string | null, text: string): void {
    this.transcript.add(this.part, { speaker, text })
  }

  /** 已經拿到的隨身東西。 */
  private get owned() {
    const { run } = this.session
    return run ? Object.entries(KEEPSAKES).filter(([id]) => run.flags[keepsakeFlag(id)]).map(([id, k]) => ({ id, ...k })) : []
  }

  /** 重看拿到的圖；沒有圖或現在不能看，回傳 false。 */
  private review(id?: string): boolean {
    const picture = this.owned.find((k) => k.picture && (!id || k.id === id))?.picture
    if (!picture || this.busy || !this.can('picture')) return false
    this.picture.begin(picture, () => this.walk(), true)
    this.to(this.picture)
    return true
  }

  /** 正常在玩：沒有黑幕，也沒有暫停。 */
  get steady(): boolean {
    return !this.busy && !this.paused
  }

  /** 畫面動得多不多：選單開著時場景是停住的；標題與對話時只有細微的動作。手機靠這個省電。 */
  get pace(): 'full' | 'calm' | 'still' {
    if (this.busy) return 'full'
    if (this.paused) return 'still'
    return this.mode === this.title || this.mode === this.dialogue || this.mode === this.picture || this.mode === this.ending ? 'calm' : 'full'
  }

  /** 手機切到別的 App：先存檔。走到一半的話打開選單，回來不會馬上被看見；對話與比武本來就會等人。 */
  rest(): void {
    this.save()
    if (this.mode === this.acting) this.openSystem()
  }

  private toggleBag(): void {
    if (this.menu.open || (this.can('bag') && !this.busy)) this.menu.toggle()
  }

  private interact(): void {
    if (this.steady) this.mode.interact?.()
  }

  click(x: number, y: number): void {
    if (this.steady) this.mode.click?.(x, y)
  }

  /** 自動存檔。戰鬥與轉場途中不存，重開會回到開戰前。 */
  save(): void {
    if (!this.saves || this.busy || !this.mode.allows.includes('save')) return
    if (this.saves.write(this.session.snapshot())) this.saveFailed = false
    else if (!this.saveFailed) {
      this.saveFailed = true
      this.hud.toast('無法存檔：瀏覽器不允許儲存資料，關閉後進度會消失')
    }
  }

  /** 換成另一份進度，回標題再讀。這一輪的東西不能再存，否則會把剛換上的蓋掉。 */
  private adopt(change: () => boolean): boolean {
    if (this.busy || !change()) return false
    void this.cut(() => this.showTitle())
    return true
  }

  // ── 換場面 ──

  private to(mode: Mode): void {
    this.mode.exit?.()
    this.mode = mode
  }

  /** 在黑幕後切換場面；期間不接受操作，換好才存檔。 */
  private async cut(change: () => void, slow = false): Promise<void> {
    if (this.busy) return
    this.busy = true
    await this.hud.fade(true, slow)
    change()
    this.busy = false
    this.save()
    await this.hud.fade(false)
  }

  /** 場面換好後，人物與鏡頭馬上就位。 */
  private settle(): void {
    this.place(1)
    this.field.snap()
  }

  get atTitle(): boolean {
    return this.mode === this.title && !this.busy
  }

  /** 進入標題畫面，背景是存檔所在的章節。 */
  showTitle(): void {
    const save = this.saves?.load() ?? { status: 'empty' as const }
    this.restore(save.status === 'ok' ? save.data : null)
    // 標題畫面不能切換自動行走，要先關掉
    this.setAuto(false)
    this.to(this.title)
    this.hud.toast()
    this.title.show(save)
    this.onTitle()
  }

  private async toTitle(): Promise<void> {
    this.save()
    await this.cut(() => this.showTitle())
  }

  private async begin(resume: boolean): Promise<void> {
    await this.cut(() => {
      this.walk()
      if (!resume) this.restore(null)
      this.hud.showChapter(this.session.chapter)
      const owed = this.session.owed()
      if (owed) this.play(owed)
    })
  }

  private restore(data: SaveData | null): void {
    this.transcript.clear()
    this.session.restore(data)
    this.stageChapter()
  }

  /** 直接進入第 index 章，沒有黑幕；act 指定從哪一關開始。 */
  load(index: number, act?: string): void {
    this.session.enter(index, null, act)
    this.stageChapter()
  }

  private advance(): void {
    this.session.nextAct()
    this.stageChapter()
  }

  /** 把場景換成 session 目前的章節或關卡，這一關要看的圖也先載好。 */
  private enterField(): void {
    this.field.load(this.session)
    if (this.session.run) this.sheets.prepare(imagesOf(this.session.run.def))
  }

  /** 依 session 目前的章節或關卡搭好整個場面，從走路開始。 */
  private stageChapter(): void {
    this.enterField()
    this.walk()
    if (!this.session.run) this.explore.reset()
    this.settle()
    this.hud.showChapter(this.session.chapter)
  }

  travel(index: number): void {
    if (this.can('travel')) void this.cut(() => this.load(index))
  }

  walk(): void {
    this.to(this.session.run ? this.acting : this.explore)
  }

  nextAct(): void {
    const { session } = this
    const { upcoming } = session
    if (!upcoming) {
      void this.cut(() => {
        const { ending } = session.chapter
        if (!ending) return this.showTitle()
        this.to(this.ending)
        this.ending.show(ending)
        this.sound('whistle-far')
      }, true)
    }
    else if (!upcoming.seamless) void this.cut(() => this.advance())
    else {
      // 場景與鏡頭都留在原地，只有事情往下走
      session.nextAct()
      this.enterField()
      this.walk()
      this.save()
    }
  }

  cutToWalk(change: () => void): void {
    void this.cut(() => {
      this.walk()
      change()
      this.settle()
      this.explore.showGoal()
    })
  }

  play(trigger: StoryTrigger, then?: () => void): boolean {
    const { session } = this
    const beat = session.story.pick(session.chapter, trigger)
    if (!beat) return false
    if (!this.auto) session.walker.stop()
    this.speak(beat, () => {
      session.story.finish(beat)
      this.walk()
      then?.()
    })
    return true
  }

  say(passage: Passage, then: () => void): void {
    this.speak(passage, () => {
      this.walk()
      then()
    })
  }

  show(picture: PictureDef, then: () => void): void {
    this.picture.begin(picture, () => {
      this.walk()
      then()
    })
    this.to(this.picture)
  }

  duel(foe: string, match: string | undefined, then: (won: boolean) => void): void {
    this.dueling.begin(foe, match, (won) => {
      this.walk()
      then(won)
    })
    this.to(this.dueling)
  }

  gain(...keepsakes: string[]): void {
    const got = keepsakes.map((id) => KEEPSAKES[id])
    this.hud.toast({ text: `拿到了${got.map((k) => k.name).join('和')}`, icon: got[0].icon })
  }

  sound(id: string): void {
    this.sounds.play(id)
  }

  private speak(passage: Passage, done: () => void): void {
    this.dialogue.begin(passage, () => {
      done()
      // done 若開了黑幕，這次會略過，等換好場面再存
      this.save()
    })
    this.to(this.dialogue)
  }

  fight(enemy: EnemyPlacement): void {
    void this.cut(() => {
      this.battle.begin(enemy)
      this.to(this.battle)
      this.settle()
    })
  }

  // ── 每一格 ──

  update(dt: number): void {
    const { steady } = this
    if (!steady || (this.mode !== this.explore && this.mode !== this.acting)) this.session.hold()
    if (steady) this.mode.update(dt)
  }

  /** alpha 是兩次 update 之間走了幾成。 */
  render(alpha: number, dt: number): void {
    this.place(alpha)
    this.field.update(dt, this.mode.talking ?? null)
    this.hud.setVital(this.session.progress)
    this.hud.setPage(this.session.run?.page ?? null)
    this.mode.draw?.()
    this.field.render(dt)
  }

  private place(alpha: number): void {
    if (this.mode.place) this.mode.place()
    else this.field.placeWalker(this.session, alpha)
  }
}

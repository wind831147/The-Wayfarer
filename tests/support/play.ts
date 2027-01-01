import { expect, vi } from 'vitest'
import type { Field } from '../../src/app/field.ts'
import { Game } from '../../src/app/game.ts'
import { Session } from '../../src/app/session.ts'
import type { Dialogue } from '../../src/content/dialogue/index.ts'
import { type Pt, Walker } from '../../src/content/maps/index.ts'
import { defaultSettings, type Input } from '../../src/core/index.ts'
import { SAVE_KEY, type SaveData, SaveStore } from '../../src/save/index.ts'
import type { BattleScene } from '../../src/battle/index.ts'
import type { ActPanel, EndingScreen, Hud, LogDialog, Menu, MoveDialog, PictureView, Sounds, SystemMenu, TitleScreen } from '../../src/ui/index.ts'

/** 玩家按住的方向與跑步鍵。 */
export interface Pad { dir: { x: number; z: number } | null; run: boolean }
export type Play = ReturnType<typeof start>

/** 單純的資料才記得下來；關卡、進度這種物件會互相指來指去。 */
const plain = (v: unknown) => typeof v !== 'object' || v === null || Object.getPrototypeOf(v) === Object.prototype

/** 用空的畫面與介面，在 Node 裡跑整個遊戲。停在標題畫面；給 save 則有一份存檔。 */
export function start(save?: Partial<SaveData>) {
  const calls: string[] = []
  const messages: string[] = []
  const written: SaveData[] = []
  /** 沒指定的方法都只記下名稱，什麼也不做。 */
  const stub = <T extends object>(own: Partial<T>): T => new Proxy(own, {
    get: (o, key) => (key in o ? Reflect.get(o, key) : (...args: unknown[]) => { calls.push(args.length && plain(args[0]) ? `${String(key)} ${JSON.stringify(args[0])}` : String(key)) }),
  }) as T

  const session = new Session()
  const text = save && JSON.stringify({ ...session.snapshot(), ...save })
  const saves = new SaveStore({ getItem: (key) => (key === SAVE_KEY && text) || null, setItem: (_, value) => { written.push(JSON.parse(value)) }, removeItem: () => {} })
  const keys = new Map<string, (e: KeyboardEvent) => void>()
  let line: string | null = null
  let lift: (() => void) | null = null
  const hud = stub<Hud>({
    setDialogue: (d: Dialogue | null) => { line = d && `${d.beat.id}:${d.index}:${d.visible}` },
    toast: (...texts: (string | { text: string })[]) => { messages.push(...texts.map((t) => (typeof t === 'string' ? t : t.text))) },
    // 黑幕停住，直到測試呼叫 screen()
    fade: (out: boolean) => { calls.push(`fade ${out}`); return new Promise<void>((done) => { lift = done }) },
  })
  const menu = stub<Menu>({ open: false } as Partial<Menu>)
  const system = stub<SystemMenu>({ open: false, settings: defaultSettings(false) } as Partial<SystemMenu>)
  const title = stub<TitleScreen>({})
  const move = stub<MoveDialog>({ open: false } as Partial<MoveDialog>)
  const log = stub<LogDialog>({ open: false } as Partial<LogDialog>)
  let bout: BattleScene | null = null
  const panel: ActPanel = stub<ActPanel>({ holding: false, running: false, selected: 'attack', confirm: () => 'attack', closePage: () => false, ink: stub<ActPanel['ink']>({}), option: 0, moveOption: (step: number) => { panel.option = Math.max(0, panel.option + Math.sign(step)) }, drawDuel: (_: unknown, scene: BattleScene) => { bout = scene } })
  let curtain: string | null = null
  const ending = stub<EndingScreen>({ show: (text: string) => { curtain = text }, hide: () => { curtain = null } })
  const sounds = stub<Sounds>({})
  const picture = stub<PictureView>({})
  const field = stub<Field>({ aboveNpc: () => ({ x: 0, y: 0 }), aboveActor: () => ({ x: 0, y: 0 }), aboveFighter: () => ({ x: 0, y: 0 }) })
  const pad: Pad = { dir: null, run: false }
  const input = { onPress: (code: string, fn: (e: KeyboardEvent) => void) => { keys.set(code, fn) }, direction: () => pad.dir, get running() { return pad.run }, holding: () => false } as unknown as Input
  const game = new Game({ session, field, hud, panel, picture, input, menu, system, title, ending, sounds, saves, move, log, dev: true })
  game.showTitle()

  const play = {
    pad, panel, picture, game, session, title, move, log, system, menu, hud, calls, messages, written,
    /** 正在播的對話，格式是「段落 id:第幾句:已顯示的字」；沒有對話時是 null。 */
    get line() { return line },
    /** 正在比武的那一場。 */
    get bout() { return bout },
    /** 結束畫面上的字；沒有就是 null。 */
    get curtain() { return curtain },
    ending,
    press: (code: string) => keys.get(code)!({ preventDefault: () => {} } as KeyboardEvent),
    tick: () => { game.update(1 / 60); game.render(1, 1 / 60) },
    /** 讓黑幕走完：全黑時換場面，再亮起來。 */
    screen: async () => {
      while (lift) {
        const done: () => void = lift
        lift = null
        done()
        await new Promise((r) => { setImmediate(r) })
      }
    },
    begin: async () => { title.onNew(); await play.screen() },
    resume: async () => { title.onContinue(); await play.screen() },
    /** 把主角放到某一格，讓那裡的事情發生。 */
    stand: (at: Pt) => {
      if (session.run) session.run.hero.jump(at[0] + 0.5, at[1] + 0.5)
      else session.walker = new Walker(session.walker.map, at)
      play.tick()
    },
    /** 讓時間過去，直到條件成立；最多十分鐘的遊戲時間。 */
    until: async (stop: () => boolean) => {
      for (let i = 0; i < 60 * 600 && !stop(); i++) {
        play.tick()
        if (game.busy) await play.screen()
      }
      expect(stop()).toBe(true)
    },
    /** 一直按下一句，直到這段對話播完。 */
    finishDialogue: () => {
      for (let i = 0; i < 1000 && line; i++) { play.press('KeyE'); play.tick() }
      expect(line).toBeNull()
    },
  }
  return play
}

/** 亂數固定，結果才能重現。 */
export const steadyLuck = () => vi.spyOn(Math, 'random').mockReturnValue(0.5)

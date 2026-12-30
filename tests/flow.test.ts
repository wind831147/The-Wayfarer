import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Field } from '../src/app/field.ts'
import { Game } from '../src/app/game.ts'
import { Session } from '../src/app/session.ts'
import type { Dialogue } from '../src/content/dialogue/index.ts'
import { type Pt, Walker } from '../src/content/maps/index.ts'
import { defaultSettings, type Input } from '../src/core/index.ts'
import { type SaveData, SaveStore } from '../src/save/index.ts'
import type { Hud, Menu, SystemMenu, TitleScreen } from '../src/ui/index.ts'

/** 用空的畫面與介面，在 Node 裡跑整個遊戲。 */
function start(save?: Partial<SaveData>) {
  const calls: string[] = []
  const messages: string[] = []
  const written: SaveData[] = []
  /** 沒指定的方法都只記下名稱，什麼也不做。 */
  const stub = <T extends object>(own: Partial<T>): T => new Proxy(own, {
    get: (o, key) => (key in o ? Reflect.get(o, key) : (...args: unknown[]) => { calls.push(args.length ? `${String(key)} ${JSON.stringify(args[0])}` : String(key)) }),
  }) as T

  const session = new Session()
  const text = save && JSON.stringify({ ...session.snapshot(), ...save })
  const saves = new SaveStore({ getItem: (key) => (key === 'four-seasons:save' && text) || null, setItem: (_, value) => { written.push(JSON.parse(value)) }, removeItem: () => {} })
  const keys = new Map<string, (e: KeyboardEvent) => void>()
  let line: string | null = null
  let lift: (() => void) | null = null
  const hud = stub<Hud>({
    setDialogue: (d: Dialogue | null) => { line = d && `${d.beat.id}:${d.index}:${d.visible}` },
    toast: (...texts: string[]) => { messages.push(...texts) },
    // 黑幕停住，直到測試呼叫 screen()
    fade: (out: boolean) => { calls.push(`fade ${out}`); return new Promise<void>((done) => { lift = done }) },
  })
  const menu = stub<Menu>({ open: false } as Partial<Menu>)
  const system = stub<SystemMenu>({ open: false, settings: defaultSettings(false) } as Partial<SystemMenu>)
  const title = stub<TitleScreen>({})
  const field = stub<Field>({ aboveNpc: () => ({ x: 0, y: 0 }), aboveFighter: () => ({ x: 0, y: 0 }) })
  const input = { onPress: (code: string, fn: (e: KeyboardEvent) => void) => { keys.set(code, fn) }, direction: () => null, running: false } as unknown as Input
  const game = new Game({ session, field, hud, input, menu, system, title, saves })
  game.showTitle()

  const flow = {
    game, session, title, system, menu, calls, messages, written,
    get line() { return line },
    press: (code: string) => keys.get(code)!({ preventDefault: () => {} } as KeyboardEvent),
    tick: (count = 1) => { for (let i = 0; i < count; i++) game.update(1 / 60); game.render(1, 1 / 60) },
    /** 讓黑幕走完：全黑時換場面，再亮起來。 */
    screen: async () => {
      while (lift) {
        const done: () => void = lift
        lift = null
        done()
        await new Promise((r) => { setImmediate(r) })
      }
    },
    begin: async () => { title.onNew(); await flow.screen() },
    /** 把主角放到某一格，讓那裡的事情發生。 */
    stand: (at: Pt) => { session.walker = new Walker(session.walker.map, at); flow.tick() },
    /** 自動行走，直到條件成立。 */
    autoUntil: async (stop: () => boolean) => {
      game.setAuto(true)
      for (let i = 0; i < 60 * 600 && !stop(); i++) {
        flow.tick()
        if (game.busy) await flow.screen()
      }
      expect(stop()).toBe(true)
    },
  }
  return flow
}

beforeEach(() => { vi.spyOn(Math, 'random').mockReturnValue(0.5) })
afterEach(() => { vi.restoreAllMocks() })

it('從標題自動走到第二章，劇情照順序播完', async () => {
  const flow = start()
  await flow.begin()
  await flow.autoUntil(() => flow.session.index === 1)
  expect([...flow.session.story.seen]).toEqual(['ch1-enter', 'ch1-sakura', 'ch1-boss', 'ch1-boss-win', 'ch1-exit'])
  expect(flow.session.snapshot().cleared).toEqual(['ch1'])
  expect(flow.written.at(-1)!.chapter).toBe('ch2')
})

describe('每個場面能做什麼', () => {
  type Flow = ReturnType<typeof start>
  const beside: Pt = [13, 16] // 村長身旁
  const scenes: Record<string, () => Promise<Flow>> = {
    標題: async () => start(),
    走路: async () => { const f = start(); await f.begin(); f.stand(beside); return f },
    對話: async () => { const f = await scenes.走路(); f.press('KeyE'); f.tick(); return f },
    戰鬥: async () => { const f = start(); await f.begin(); f.stand([37, 19]); await f.screen(); f.tick(); return f },
    黑幕: async () => { const f = await scenes.走路(); f.game.travel(1); f.tick(); return f },
    背包開著: async () => { const f = await scenes.走路(); Object.assign(f.menu, { open: true }); return f },
  }
  const actions: Record<string, (f: Flow) => void> = {
    自動行走: (f) => f.press('KeyP'),
    系統選單: (f) => f.press('Escape'),
    背包: (f) => f.press('KeyI'),
    互動: (f) => f.press('KeyE'),
    點地圖: (f) => f.game.click(10, 10),
    換章: (f) => f.press('Digit3'),
    存檔: (f) => f.game.save(),
  }
  /** 看得到的結果。操作前後不同，就是有作用。 */
  const look = (f: Flow) => {
    f.game.render(1, 1 / 60)
    return JSON.stringify([f.game.auto, f.line, f.written.length, f.calls.filter((c) => /^(toggle|show |confirm|closeItems|pick|fade)/.test(c))])
  }

  it.each([
    ['標題', []],
    ['走路', ['自動行走', '系統選單', '背包', '互動', '點地圖', '換章', '存檔']],
    ['對話', ['自動行走', '系統選單', '互動', '點地圖', '換章', '存檔']],
    ['戰鬥', ['自動行走', '系統選單', '互動']], // Esc 在戰鬥中是收起道具清單
    ['黑幕', ['自動行走']],
    ['背包開著', ['背包', '存檔']],
  ])('%s', async (scene, allowed) => {
    const works: string[] = []
    for (const [name, act] of Object.entries(actions)) {
      const flow = await scenes[scene]()
      const before = look(flow)
      act(flow)
      if (look(flow) !== before) works.push(name)
    }
    expect(works).toEqual(allowed)
  })

  it('Esc 在戰鬥中收起道具清單，其他時候開選單', async () => {
    const fighting = await scenes.戰鬥()
    fighting.press('Escape')
    expect(fighting.calls).toContain('closeItems')
    const walking = await scenes.走路()
    walking.press('Escape')
    expect(walking.calls).toContain('show false')
    expect(walking.calls).not.toContain('closeItems')
  })
})

describe('換場面', () => {
  it('對話播完接著開戰，全黑才換；戰鬥中不存檔', async () => {
    const flow = start({ seen: ['ch1-enter'], visited: [], defeated: ['road'] })
    flow.title.onContinue()
    await flow.screen()
    const entered = () => flow.calls.some((c) => c.startsWith('enterBattle') && c.includes('guardian'))
    flow.stand([44, 20])
    expect(flow.line).toMatch(/^ch1-boss:0/)
    for (let i = 0; i < 6; i++) flow.press('KeyE')
    flow.tick()
    expect([flow.line, flow.game.busy]).toEqual([null, true])
    expect(entered()).toBe(false)
    const saved = flow.written.length
    await flow.screen()
    flow.tick(30)
    expect(entered()).toBe(true)
    flow.game.save()
    expect(flow.written.length).toBe(saved)
  })

  it('打贏後亮起來就在播戰勝劇情，存檔已記下打倒了誰', async () => {
    const flow = start({ seen: ['ch1-enter', 'ch1-boss'], level: 8 })
    flow.title.onContinue()
    await flow.screen()
    flow.session.progress.rest()
    flow.stand([44, 20])
    await flow.screen()
    await flow.autoUntil(() => flow.line !== null)
    expect(flow.line).toMatch(/^ch1-boss-win:0/)
    expect(flow.messages.at(-1)).toBe('光柱亮了起來')
    expect(flow.written.at(-1)!.defeated).toContain('guardian')
  })

  it('自動行走打輸頭目就停手，回到休息處並補滿體力', async () => {
    const flow = start({ seen: ['ch1-enter', 'ch1-boss'], hp: 1 })
    flow.title.onContinue()
    await flow.screen()
    flow.stand([44, 20])
    await flow.screen()
    await flow.autoUntil(() => flow.messages.includes('醒來時，已經回到了休息的地方'))
    const { session, game } = flow
    expect(game.auto).toBe(false)
    expect([session.walker.cell, session.progress.hp]).toEqual([session.tour.map.recipe.spawn, session.progress.stats.hp])
    expect(session.guard).not.toBeNull()
  })

  it('從對話中回到標題：先存檔、關掉自動行走，之後不再存', async () => {
    const flow = start()
    await flow.begin()
    flow.game.setAuto(true)
    flow.tick(200)
    expect(flow.line).toMatch(/^ch1-enter/)
    flow.system.onTitle()
    const saved = flow.written.length
    await flow.screen()
    flow.game.save()
    expect([flow.game.auto, flow.line, flow.written.length]).toEqual([false, null, saved])
    expect(flow.calls.filter((c) => c.startsWith('show {'))).toHaveLength(2) // 開機一次，回來一次
  })
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type Play, start, steadyLuck } from './support/play.ts'
import { foe } from './support/tiny-world.ts'

// 測的是流程規則，所以用測試專用的小世界；正式內容走不走得完在 playthrough.test.ts
vi.mock('../src/characters/characters.ts', () => import('./support/tiny-world.ts'))
vi.mock('../src/content/maps/recipes/index.ts', () => import('./support/tiny-world.ts'))
vi.mock('../src/content/story/story.ts', () => import('./support/tiny-world.ts'))

beforeEach(steadyLuck)
afterEach(() => { vi.restoreAllMocks() })

it('從標題自動走到第二章，劇情照順序播完', async () => {
  const play = start()
  await play.begin()
  play.game.setAuto(true)
  await play.until(() => play.session.index === 1)
  expect([...play.session.story.seen]).toEqual(['arrive', 'well', 'stop', 'yield', 'leave'])
  expect(play.session.snapshot().cleared).toEqual(['t1'])
  expect(play.written.at(-1)!.chapter).toBe('t2')
})

describe('每個場面能做什麼', () => {
  const scenes: Record<string, () => Promise<Play>> = {
    標題: async () => start(),
    走路: async () => { const p = start(); await p.begin(); p.stand([4, 3]); return p }, // 站在人旁邊
    對話: async () => { const p = await scenes.走路(); p.press('KeyE'); p.tick(); return p },
    戰鬥: async () => { const p = start(); await p.begin(); p.stand(foe('north').at); await p.screen(); p.tick(); return p },
    黑幕: async () => { const p = await scenes.走路(); p.game.travel(1); p.tick(); return p },
    背包開著: async () => { const p = await scenes.走路(); Object.assign(p.menu, { open: true }); return p },
  }
  const actions: Record<string, (p: Play) => void> = {
    自動行走: (p) => p.press('KeyP'),
    系統選單: (p) => p.press('Escape'),
    背包: (p) => p.press('KeyI'),
    互動: (p) => p.press('KeyE'),
    點地圖: (p) => p.game.click(10, 10),
    換章: (p) => p.press('Digit2'),
    存檔: (p) => p.game.save(),
  }
  /** 看得到的結果。操作前後不同，就是有作用。 */
  const look = (p: Play) => {
    p.game.render(1, 1 / 60)
    return JSON.stringify([p.game.auto, p.line, p.written.length, p.calls.filter((c) => /^(toggle|show |confirm|closeItems|pick|fade)/.test(c))])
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
      const play = await scenes[scene]()
      const before = look(play)
      act(play)
      if (look(play) !== before) works.push(name)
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
    const play = start({ seen: ['arrive'] })
    await play.resume()
    const entered = () => play.calls.some((c) => c.startsWith('enterBattle') && c.includes('gate'))
    play.stand(foe('gate').at)
    expect(play.line).toMatch(/^stop:0/)
    play.finishDialogue()
    expect(play.game.busy).toBe(true)
    expect(entered()).toBe(false)
    const saved = play.written.length
    await play.screen()
    play.tick()
    expect(entered()).toBe(true)
    play.game.save()
    expect(play.written.length).toBe(saved)
  })

  it('打贏後亮起來就在播戰勝劇情，存檔已記下打倒了誰', async () => {
    const play = start({ seen: ['arrive', 'stop'] })
    await play.resume()
    play.stand(foe('gate').at)
    play.game.setAuto(true)
    await play.until(() => play.line !== null)
    expect(play.line).toMatch(/^yield:0/)
    expect(play.messages.at(-1)).toBe('光柱亮了起來')
    expect(play.written.at(-1)!.defeated).toEqual(['gate'])
  })

  it('自動行走打輸頭目就停手，回到休息處並補滿體力', async () => {
    const play = start({ seen: ['arrive', 'stop'], hp: 1 })
    await play.resume()
    play.stand(foe('gate').at)
    play.game.setAuto(true)
    await play.until(() => play.messages.includes('醒來時，已經回到了休息的地方'))
    const { session, game } = play
    expect(game.auto).toBe(false)
    expect([session.walker.cell, session.progress.hp]).toEqual([[2, 6], session.progress.stats.hp])
    expect(session.guard).toBe(foe('gate'))
  })

  it('從對話中回到標題：先存檔、關掉自動行走，之後不再存', async () => {
    const play = start()
    await play.begin()
    play.game.setAuto(true)
    await play.until(() => play.line !== null)
    play.system.onTitle()
    const saved = play.written.length
    await play.screen()
    play.game.save()
    expect([play.game.auto, play.line, play.written.length]).toEqual([false, null, saved])
    expect(play.calls.filter((c) => c.startsWith('show {'))).toHaveLength(2) // 開機一次，回來一次
  })
})

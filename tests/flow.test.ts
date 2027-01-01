import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Battle } from '../src/battle/index.ts'
import { type Play, start, steadyLuck } from './support/play.ts'
import { foe, ITEM } from './support/tiny-world.ts'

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
    ['對話', ['自動行走', '系統選單', '互動', '點地圖', '存檔']], // 換章會丟掉正在播的劇情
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

describe('回看對話', () => {
  it('從選單看這一關說過的話；回標題重來就沒有了', async () => {
    const play = start()
    await play.begin()
    play.stand([4, 3]) // 站在人旁邊
    play.press('KeyE')
    play.tick()
    play.finishDialogue()
    expect(play.game['spoken'].length).toBeGreaterThan(0)
    play.system.onTitle()
    await play.screen()
    expect(play.game['spoken']).toEqual([])
  })
})

describe('一章分成很多關', () => {
  const at = (play: Play) => [play.session.run?.def.id, play.session.run?.goal]
  const last = (play: Play) => { const { chapter, act, flags } = play.written.at(-1)!; return { chapter, act, flags } }

  it('照順序走完三關：換目標、播對白、記旗標、換圖，每關開頭自動存檔，最後回到標題', async () => {
    const play = start({ chapter: 't3' })
    await play.resume()
    play.tick()
    expect(at(play)).toEqual(['dawn', '走到樹下'])
    expect(last(play)).toEqual({ chapter: 't3', act: 'dawn', flags: {} })

    play.stand([6, 6])
    expect(play.line).toMatch(/^under-tree:0/)
    play.finishDialogue()
    play.tick()
    // 緊接著的下一關：沒有黑幕，人留在原地
    expect(play.game.busy).toBe(false)
    expect(at(play)).toEqual(['noon', '去井邊'])
    expect(play.session.walker.cell).toEqual([6, 6])
    expect(last(play)).toEqual({ chapter: 't3', act: 'noon', flags: { met: '是' } })

    play.stand([12, 2])
    play.finishDialogue()
    play.tick()
    await play.screen()
    play.tick()
    expect(at(play)).toEqual(['night', ''])
    expect([play.session.walker.map.recipe.id, play.session.walker.cell]).toEqual(['hall', [2, 6]])
    expect(last(play).act).toBe('night')

    play.stand([4, 6])
    // 全螢幕看圖：該看的看過才關得掉，看完回到走路並且拿到圖
    play.press('Escape')
    play.tick()
    expect(play.messages).not.toContain('拿到了小人圖')
    play.press('ArrowRight')
    play.press('KeyE')
    play.tick()
    play.tick()
    expect(play.messages).toContain('拿到了小人圖')

    // 就地比武：沒有黑幕、不存檔，打完記下輸贏接著走
    play.stand([7, 6])
    const saved = play.written.length
    for (let i = 0; i < 60 * 60 && !play.session.run!.flags.result; i++) { play.press('KeyE'); play.tick() }
    expect(play.session.run!.flags.result).toBe('贏')
    expect([play.game.busy, play.written.length]).toEqual([false, saved])

    play.stand([9, 6])
    play.tick()
    await play.screen()
    expect(play.calls.filter((c) => c.startsWith('show {'))).toHaveLength(2) // 開機一次，走完回來一次
  })

  it('同一段對白依旗標換句子', async () => {
    for (const [met, text] of [['是', '見過了。'], ['否', '沒見過。']]) {
      const play = start({ chapter: 't3', act: 'noon', flags: { met } })
      await play.resume()
      play.stand([12, 2])
      play.press('KeyE') // 一次顯示整句
      play.tick()
      expect(play.line).toBe(`at-well:0:${text}`)
    }
  })

  it('關中途關掉：回到這一關的開頭，中途記的旗標不算', async () => {
    const play = start({ chapter: 't3' })
    await play.resume()
    play.stand([6, 6])
    play.session.run!.flags.met = '是'
    play.game.save()
    const again = start(play.written.at(-1))
    await again.resume()
    again.tick()
    expect(at(again)).toEqual(['dawn', '走到樹下'])
    expect([again.session.walker.cell, again.session.run!.flags]).toEqual([[2, 6], {}])
  })

  it('比武輸了照樣往下走，只是旗標不同；比武中 Esc 開選單，回標題不會存到一半的東西', async () => {
    const play = start({ chapter: 't3', act: 'night', flags: { met: '是' } })
    await play.resume()
    const fight = async () => {
      play.stand([4, 6])
      play.press('ArrowRight')
      for (let i = 0; i < 4; i++) { play.press('KeyE'); play.tick() }
      play.stand([7, 6])
    }
    await fight()
    play.press('Escape')
    expect(play.calls).toContain('show false')
    // 招式頁攤開時 Esc 是返回，不開選單
    const menus = () => play.calls.filter((c) => c === 'show false').length
    const before = menus()
    play.panel.closePage = () => true
    play.press('Escape')
    expect(menus()).toBe(before)
    play.panel.closePage = () => false
    play.press('Escape')
    expect(menus()).toBe(before + 1)
    play.system.onTitle()
    await play.screen()
    expect(last(play)).toEqual({ chapter: 't3', act: 'night', flags: { met: '是' } })

    await play.resume()
    await fight()
    vi.spyOn(Battle.prototype, 'act').mockImplementation(function (this: Battle) { this.result = 'lose'; this.hero.hp = 0; return [{ kind: 'end', result: 'lose' }] })
    for (let i = 0; i < 1000 && !play.session.run!.flags.result; i++) { play.press('KeyE'); play.tick() }
    expect(play.session.run!.flags.result).toBe('輸')
    play.stand([9, 6])
    play.tick()
    await play.screen()
    expect(play.messages.join()).not.toMatch(/經驗|休息|擊退/)
  })

  it('手機切到別的 App：走到一半會存檔並打開選單；對話本來就會等人，只存檔', async () => {
    const play = start({ chapter: 't3' })
    await play.resume()
    play.tick()
    const look = () => [play.written.length, play.calls.filter((c) => c === 'show false').length]
    const [saved] = look()
    play.game.rest()
    expect(look()).toEqual([saved + 1, 1])
    play.stand([6, 6])
    expect(play.line).toMatch(/^under-tree/)
    play.game.rest()
    expect(look()).toEqual([saved + 2, 1])
  })

  it('玩到一半換成搬來的進度：回到標題，這一輪的東西不會再存進去蓋掉它', async () => {
    const play = start({ chapter: 't3' })
    await play.resume()
    play.tick()
    play.written.length = 0
    const moved = { ...play.session.snapshot(), act: 'noon', flags: { met: '是' } }
    expect(play.move.onReplace(moved)).toBe(true)
    play.game.save()
    await play.screen()
    play.game.save()
    // 第一筆是原本那份的備份，最後一筆是搬來的
    expect(play.written).toHaveLength(2)
    expect(last(play)).toEqual({ chapter: 't3', act: 'noon', flags: { met: '是' } })
    expect(play.game.atTitle).toBe(true)
  })

  it('拿到的圖可以在走路中重看，看的時候不會走動；沒拿到就沒有', async () => {
    const play = start({ chapter: 't3' })
    await play.resume()
    play.press('KeyI')
    play.pad.dir = { x: 1, z: 0 }
    play.tick()
    const { x } = play.session.walker
    expect(x).toBeGreaterThan(2.5)
    play.session.run!.flags.got_chart = '有'
    play.press('KeyI')
    for (let i = 0; i < 30; i++) play.tick()
    expect(play.session.walker.x).toBe(x)
    play.press('Escape')
    play.tick()
    play.tick()
    expect(play.session.walker.x).toBeGreaterThan(x)
  })

  it('玩家自己走：有方向就走、不能跑的關照樣用走的、不會穿過別人', async () => {
    const play = start({ chapter: 't3' })
    await play.resume()
    const { walker } = play.session
    Object.assign(play.pad, { dir: { x: 1, z: 0 }, run: true })
    for (let i = 0; i < 30; i++) play.tick()
    expect(walker.x).toBeCloseTo(3.5, 0) // 走路每秒 2 格，跑步 3 格
    play.session.run!.actor('friend').jump(5, walker.z)
    const friend = play.session.run!.actor('friend')
    for (let i = 0; i < 75; i++) {
      play.tick()
      expect(friend.distanceTo(walker.x, walker.z)).toBeGreaterThan(0.6)
    }
    const { x } = walker
    play.pad.dir = { x: -1, z: 0 }
    for (let i = 0; i < 30; i++) play.tick()
    expect(walker.x).toBeLessThan(x - 0.5) // 走得開，不會黏住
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

  it('對話播到一半就關掉，下次打開會接著播，不會消失', async () => {
    /** 用現在瀏覽器裡的存檔重新打開網頁。 */
    const reopen = async (play: Play) => {
      const again = start(play.written.at(-1))
      await again.resume()
      return again
    }
    const walking = start({ seen: ['arrive'] })
    await walking.resume()
    walking.stand([12, 2])
    expect(walking.line).toMatch(/^well:0/)
    const well = await reopen(walking)
    well.tick()
    expect(well.line).toMatch(/^well:0/)
    well.finishDialogue()
    const later = await reopen(well)
    later.tick()
    expect(later.line).toBeNull() // 播完就不再播

    const fighting = start({ seen: ['arrive', 'stop'] })
    await fighting.resume()
    fighting.stand(foe('gate').at)
    fighting.game.setAuto(true)
    await fighting.until(() => fighting.line !== null)
    const won = await reopen(fighting)
    won.tick()
    expect(won.line).toMatch(/^yield:0/)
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

  it('有存檔時按新的旅程，舊進度全部清掉', async () => {
    const play = start({ chapter: 't2', at: [5, 6], level: 5, seen: ['arrive'], cleared: ['t1'], bag: { [ITEM]: 3 } })
    await play.begin()
    const { chapter, at, level, seen, cleared, bag } = play.written.at(-1)!
    expect({ chapter, at, level, seen, cleared, bag }).toEqual({ chapter: 't1', at: [2, 6], level: 1, seen: [], cleared: [], bag: {} })
  })

  it('逃跑後留在原地不會馬上又開戰，走遠再回來才會', async () => {
    const play = start({ seen: ['arrive'] })
    await play.resume()
    play.stand(foe('north').at)
    await play.screen()
    const battles = () => play.calls.filter((c) => c.startsWith('enterBattle')).length
    expect(battles()).toBe(1)
    play.hud.onCommand('flee')
    await play.until(() => play.session.escaped === foe('north') && !play.game.busy)
    for (let i = 0; i < 120; i++) play.tick()
    await play.screen()
    expect(battles()).toBe(1)
    play.stand([10, 6])
    play.stand(foe('north').at)
    await play.screen()
    expect(battles()).toBe(2)
  })

  it('頭目還在時，走到出口只會提醒一次，不能離開', async () => {
    const play = start({ seen: ['arrive', 'stop'] })
    await play.resume()
    play.session.escaped = foe('gate') // 站在出口就在他旁邊，先不算碰到
    play.stand([21, 6])
    for (let i = 0; i < 30; i++) play.tick()
    await play.screen()
    expect(play.session.index).toBe(0)
    expect(play.messages.filter((m) => m.includes('光柱沒有反應'))).toHaveLength(1)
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
    const before = play.written.length
    play.system.onTitle()
    const saved = play.written.length
    expect(saved).toBe(before + 1)
    expect(play.written.at(-1)!.at).toEqual(play.session.walker.cell)
    await play.screen()
    play.game.save()
    expect([play.game.auto, play.line, play.written.length]).toEqual([false, null, saved])
    expect(play.calls.filter((c) => c.startsWith('show {'))).toHaveLength(2) // 開機一次，回來一次
  })
})

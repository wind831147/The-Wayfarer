import { describe, expect, it, vi } from 'vitest'
import type { Controls } from '../src/content/acts/activity.ts'
import { ActRun } from '../src/content/acts/act-run.ts'
import { LANTERN } from '../src/content/acts/follow.ts'
import { Picture } from '../src/content/acts/picture.ts'
import type { ActDef, Step } from '../src/content/acts/types.ts'
import type { MapRecipe, Pt } from '../src/content/maps/types.ts'

// 測的是一關怎麼進行的規則，地圖用這裡自己的兩張：一張平地、一張中間有石階
vi.mock('../src/content/maps/recipes/index.ts', () => {
  const recipe = (id: string, ops: MapRecipe['ops']): MapRecipe => ({ id, name: id, season: 'spring', size: [60, 12], seed: 1, base: 'grass', spawn: [1, 5], exit: [58, 5], waypoints: [], ops })
  return { MAPS: {
    flat: recipe('flat', []),
    hill: recipe('hill', [
      { op: 'rect', at: [0, 0], size: [20, 12], h: 1 },
      { op: 'stairs', at: [20, 4], size: [1, 3], h: 0.5, up: 'w' },
    ]),
  } }
})

const DT = 1 / 60
const IDLE: Controls = { dir: null, run: false, press: false, hold: false, choice: null }
const EAST = { ...IDLE, dir: { x: 1, z: 0 } }
const WEST = { ...IDLE, dir: { x: -1, z: 0 } }

function play(steps: Step[], patch: Partial<ActDef> = {}, before?: ActRun) {
  const def: ActDef = { id: 'x', title: '', map: 'flat', tone: 'qing', hero: { who: 'me', at: [5, 5] }, cast: [{ who: 'mom', at: [15, 5] }], steps, ...patch }
  const run = new ActRun(def, {}, { walk: 4, run: 7 }, before)
  const said: string[] = []
  const tick = (controls: Partial<Controls> = {}) => {
    run.update(DT, { ...IDLE, ...controls })
    for (const f of run.floats) if (said.at(-1) !== f.text && f.left > 1) said.push(f.text)
  }
  return {
    run, said, tick,
    /** 過幾秒；給函式就每一格重新決定怎麼按。 */
    wait: (seconds: number, controls: Partial<Controls> | (() => Partial<Controls>) = {}) => {
      for (let t = 0; t < seconds; t += DT) tick(typeof controls === 'function' ? controls() : controls)
    },
    /** 直到成立；最多一分鐘。 */
    until: (stop: () => boolean, controls: Partial<Controls> | (() => Partial<Controls>) = {}) => {
      for (let i = 0; i < 3600 && !stop(); i++) tick(typeof controls === 'function' ? controls() : controls)
      expect(stop()).toBe(true)
    },
    done: () => run.request?.ask === 'next',
  }
}

describe('浮字、提示、按鍵', () => {
  it('同一個人的浮字一句一句出來，對白等浮字說完才開口', () => {
    const { run, wait, until } = play([
      { do: 'float', who: 'me', text: '一' }, { do: 'float', who: 'me', text: '二' }, { do: 'float', who: 'mom', text: '三' },
      { do: 'say', passage: { id: 'p', lines: [{ speaker: 'me', text: '四' }] } },
    ])
    expect(run.floats.map((f) => f.text)).toEqual(['一', '三'])
    wait(2.5)
    expect(run.floats.map((f) => f.text)).toEqual(['二'])
    expect(run.request).toBeNull()
    until(() => run.request?.ask === 'say')
    expect(run.floats).toEqual([])
    run.resume()
    expect(run.request).toEqual({ ask: 'next' })
  })

  it('跑步提示：兩秒沒跑再亮一次，跑了三步就收起來', () => {
    const { run, wait } = play([{ do: 'hint', text: '按住跑', touch: '點一下跑', until: 'run' }, { do: 'reach', zone: [[50, 0], [1, 12]] }], { run: true, cast: [] })
    wait(2.1, EAST)
    expect(run.hint).toEqual({ text: '按住跑', touch: '點一下跑', flash: 1 })
    wait(0.5, { ...EAST, run: true })
    expect(run.hint).toBeNull()
  })

  it('提示可以晚一點才出現，走了三步就收起來', () => {
    const steps: Step[] = [{ do: 'hint', text: '怎麼走', until: 'walk', after: 1 }, { do: 'reach', zone: [[50, 0], [1, 12]] }]
    const slow = play(steps, { cast: [] })
    slow.wait(0.8)
    expect(slow.run.hint).toBeNull()
    slow.wait(0.4)
    expect(slow.run.hint?.text).toBe('怎麼走')
    slow.wait(1, EAST)
    expect(slow.run.hint).toBeNull()
  })

  it('寫了 away 的人還沒到場，畫面上沒有他，叫他上場才出現', () => {
    const { run, wait } = play([{ do: 'wait', seconds: 1 }, { do: 'put', who: 'mom', at: [8, 5] }, { do: 'wait', seconds: 1 }], { cast: [{ who: 'mom', at: [15, 5], away: true }] })
    wait(0.5)
    expect(run.cast.has('mom')).toBe(false)
    wait(0.7)
    expect(run.cast.get('mom')!.walker.cell).toEqual([8, 5])
  })

  it('用滑鼠點遠處：路上站著人就繞過去', () => {
    const { run, tick, until } = play([{ do: 'reach', zone: [[25, 5], [1, 1]] }])
    tick()
    expect(run.tap(25.5, 5.5)).toBe(true)
    until(() => run.request?.ask === 'next')
  })

  it('不能跑的關：照樣用走的，只說一次', () => {
    const { run, wait, said } = play([{ do: 'reach', zone: [[50, 0], [1, 12]] }], { noRun: '不能跑。' })
    wait(1, { ...EAST, run: true })
    expect(run.hero.x).toBeCloseTo(5.5 + 4, 0)
    wait(5, { run: true })
    expect(said).toEqual(['不能跑。'])
  })

  it('按住才算數，放開會退；沒按就自己做', () => {
    const a = play([{ do: 'press', label: '推', hold: 1 }])
    a.wait(0.8, { hold: true })
    expect(a.run.prompt?.held).toBeCloseTo(0.8, 1)
    a.wait(0.3)
    expect(a.run.prompt?.held).toBeLessThan(0.3)
    a.wait(1.1, { hold: true })
    expect(a.done()).toBe(true)
    const b = play([{ do: 'press', label: '數', auto: 4 }])
    b.wait(3.9)
    expect(b.done()).toBe(false)
    b.wait(0.2)
    expect(b.done()).toBe(true)
  })

  it('走不出去的地方：退回來、說一句，轉身走得開', () => {
    const { run, wait, said } = play([
      { do: 'fence', fences: [{ zone: [[8, 0], [1, 12]], who: 'me', text: '那邊沒有燈。' }, { zone: [[4, 0], [10, 12]], keep: true, who: 'me', text: '還有杯子。' }] },
      { do: 'reach', zone: [[50, 0], [1, 12]] },
    ])
    wait(2, EAST)
    expect(run.hero.x).toBeLessThan(8)
    expect(said).toEqual(['那邊沒有燈。'])
    wait(2, WEST)
    expect(run.hero.x).toBeGreaterThanOrEqual(4)
    expect(said).toEqual(['那邊沒有燈。', '還有杯子。'])
  })
})

describe('走近按一下', () => {
  const look = (text: string): Step[] => [{ do: 'float', who: 'me', text }]
  const points: Step = { do: 'points', need: ['cup1', 'cup2'], tally: { 1: look('第一只') }, points: [
    { id: 'cup1', at: [7, 5], label: '收杯子', steps: look('收一') },
    { id: 'cup2', at: [9, 5], label: '收杯子', after: ['cup1'], steps: look('收二') },
    { id: 'mom', who: 'mom', label: '說話', again: true, steps: look('還有杯子。') },
  ] }

  it('寫了 count 就數做完幾個，全部做完收起來', () => {
    const { run, tick, until } = play([{ ...points, count: 'cup' } as Step, { do: 'wait', seconds: 9 }], { cast: [{ who: 'mom', at: [5, 7] }] })
    expect(run.tally).toEqual({ icon: 'cup', done: 0, total: 2 })
    until(() => run.prompt?.label === '收杯子', EAST)
    tick({ press: true })
    tick()
    expect(run.tally?.done).toBe(1)
    until(() => run.prompt?.label === '收杯子', EAST)
    tick({ press: true })
    tick()
    tick()
    expect(run.tally).toBeNull()
  })

  it('做完要做的才往下；有先後、可以限定重複，做到第幾個另外發生一件事', () => {
    const { run, tick, until, said, done } = play([points, { do: 'goal', text: '好了' }, { do: 'wait', seconds: 9 }], { cast: [{ who: 'mom', at: [5, 7] }] })
    tick()
    // 兩個都在一格半裡：先做目前任務要做的，不是比較近的人
    expect(run.prompt?.label).toBe('收杯子')
    expect(run.marks.map(({ at, near }) => ({ at, near }))).toEqual([{ at: [7, 5], near: true }, { at: [5, 7], near: false }])
    until(() => run.prompt?.label === '收杯子', EAST)
    tick({ press: true })
    tick()
    expect(run.marks.map((m) => m.at)).toEqual([[9, 5], [5, 7]])
    until(() => run.prompt?.label === '說話', { dir: { x: -0.5, z: 0.5 } })
    tick({ press: true })
    tick({ press: true })
    expect(run.goal).toBe('')
    until(() => run.prompt?.label === '收杯子', { dir: { x: 0.8, z: -0.4 } })
    tick({ press: true })
    tick()
    expect(run.goal).toBe('好了')
    until(done)
    expect(said).toEqual(['收一', '第一只', '還有杯子。', '收二'])
  })

  it('還差幾步就按：自己走過去做；太遠或隔著高低差就當作沒按', () => {
    const far = (at: Pt): Step => ({ do: 'points', need: ['a'], points: [{ id: 'a', at, label: '看', steps: look('看到了') }] })
    const a = play([far([9, 5]), { do: 'wait', seconds: 9 }])
    a.tick({ press: true })
    expect(a.said).toEqual([])
    a.until(() => a.said.length > 0)
    const b = play([far([14, 5])])
    b.tick({ press: true })
    b.wait(4)
    expect(b.said).toEqual([])
  })

  it('東西擺在站的那一格旁邊時，離東西近也算', () => {
    const { run, tick } = play([{ do: 'points', need: ['a'], points: [{ id: 'a', at: [9, 5], on: [7, 5, 1], label: '看', steps: [] }] }])
    tick()
    expect(run.marks).toEqual([{ at: [9, 5], over: { x: 7.5, z: 5.5, y: 1 }, near: true, must: true }])
  })

  it('用滑鼠點亮點：走過去並且自己按下去；方向鍵一動就取消', () => {
    const { run, tick, until, wait } = play([points])
    tick()
    expect(run.tap(7.5, 5.5)).toBe(true)
    until(() => run.marks[0]?.at[0] === 9)
    run.tap(9.5, 5.5)
    tick(WEST)
    wait(3)
    expect(run.request).toBeNull()
  })
})

describe('跟著走', () => {
  const follow = (stops: Extract<Step, { do: 'follow' }>['stops'], route: Pt[] = [[5, 5], [50, 5]]): Step => ({
    do: 'follow', who: 'mom', route, stops, until: [[40, 0], [12, 12]], says: { seen: ['縮回來', '沒看見', '我是竹子'], close: '太近了。', ahead: '不能走到前面。', back: '往前走了。' },
  })
  const lantern = { kind: 'lantern' as const, at: [20, 5] as Pt, back: [6, 5] as Pt, hint: '先別動。' }

  it('停燈：先預告再變大，圈裡不動就沒事，她接著走', () => {
    const { run, tick, until, wait } = play([follow([lantern])], { hero: { who: 'me', at: [11, 5] } })
    // 一直跟到離她三格多，她停下就放開
    until(() => run.ring?.next === LANTERN.wide, () => (run.actor('mom').x - run.hero.x > 5 ? EAST : {}))
    tick()
    expect(run.hint?.text).toBe('先別動。')
    expect([run.ring!.r, run.ring!.hot]).toEqual([LANTERN.near, false])
    const x = run.hero.x
    until(() => run.ring!.hot)
    expect(run.ring!.r).toBe(LANTERN.wide)
    until(() => !run.ring!.hot)
    expect(run.hero.x).toBe(x)
    expect(run.hint).toBeNull()
    tick()
    wait(1)
    expect(run.actor('mom').x).toBeGreaterThan(21)
  })

  it('在圈裡動了：暗半秒，兩個人都退回去；同一個停點兩次以後不再變大', () => {
    const { run, until, said } = play([follow([lantern])], { hero: { who: 'me', at: [12, 5] } })
    for (const n of [1, 2]) {
      until(() => run.dark === 1, EAST)
      until(() => run.dark === 0)
      expect(run.hero.walker.cell).toEqual([6, 5])
      expect(run.actor('mom').x - run.hero.x).toBeCloseTo(6, 0)
      expect(said.at(-1)).toBe(['縮回來', '沒看見'][n - 1])
    }
    // 第三次照走不誤，光圈一直是小的
    let widest = 0
    until(() => run.request !== null, () => { widest = Math.max(widest, run.ring?.r ?? 0); return EAST })
    expect(widest).toBe(LANTERN.near)
  })

  it('光圈外照走，不算被看見', () => {
    const { run, until } = play([follow([lantern])], { hero: { who: 'me', at: [5, 5] } })
    until(() => !!run.ring?.hot, () => (run.hero.x < 12 ? EAST : {}))
    const x = run.hero.x
    until(() => run.hero.x > x + 0.8, EAST)
    expect(run.dark).toBe(0)
  })

  it('太近會停住，走不到她前面', () => {
    const { run, until, wait, said } = play([follow([])], { hero: { who: 'me', at: [12, 5] } })
    until(() => run.request !== null, () => { expect(run.hero.x).toBeLessThan(run.actor('mom').x - 1.8); return EAST })
    expect(said).toEqual([])
    const b = play([follow([lantern])], { hero: { who: 'me', at: [12, 5] } })
    b.until(() => b.said.includes('太近了。'), () => (b.run.dark ? {} : EAST))
    wait(0)
  })

  it('落後十六格她停下來等，剩十格才走，不舉燈', () => {
    const { run, wait, until } = play([follow([])], { hero: { who: 'me', at: [5, 5] } })
    wait(6)
    const { x } = run.actor('mom')
    expect(x - run.hero.x).toBeCloseTo(16, 0)
    expect(run.ring!.r).toBe(LANTERN.near)
    until(() => x - run.hero.x < 10.5, () => { expect(run.actor('mom').x).toBe(x); return EAST })
    wait(1, EAST)
    expect(run.actor('mom').x).toBeGreaterThan(x)
  })

  it('他先到了附近也要等她走到；她停下以後不必走進她的燈光裡', () => {
    const { run, until, done, tick } = play([follow([])], { hero: { who: 'me', at: [12, 5] } })
    until(() => run.hero.x > 42, EAST)
    expect(run.request).toBeNull()
    until(done, () => (run.request ? {} : { dir: null }))
    expect(run.actor('mom').x).toBeGreaterThan(50)
    expect(run.actor('mom').x - run.hero.x).toBeGreaterThan(LANTERN.near)
    tick()
  })

  it('往回走三格提醒他一聲，她照樣往前走；站著不動二十秒她咳一聲', () => {
    const { run, wait, said } = play([follow([])], { hero: { who: 'me', at: [10, 5] } })
    wait(1, WEST)
    const { x } = run.actor('mom')
    expect(said).toEqual(['往前走了。'])
    wait(0.3)
    expect(run.actor('mom').x).toBeGreaterThan(x)
    wait(20.5)
    expect(run.sounds).toContain('cough')
  })

  it('照路：站在石階底下等他踏下最後一階；不判定，等久了晃一下燈', () => {
    const stairs = { kind: 'stairs' as const, at: [24, 5] as Pt, half: '好亮。' }
    const { run, wait, until, said } = play([follow([stairs])], { map: 'hill', hero: { who: 'me', at: [10, 5] } })
    const mom = run.actor('mom')
    until(() => mom.lampBack, () => (run.hero.x < 17 ? EAST : {}))
    wait(3, () => (run.hero.x < 20.4 ? EAST : {}))
    expect([mom.sway, run.dark, Math.floor(mom.x)]).toEqual([0, 0, 24])
    wait(5)
    expect(mom.sway).toBe(1)
    until(() => said.includes('好亮。'), EAST)
    until(() => !mom.lampBack, EAST)
    expect(run.hero.x).toBeGreaterThanOrEqual(20.9)
  })
})

it('數茶：按了馬上數，沒按兩秒後自己數；最後一杯數完，按鍵馬上收掉', () => {
  const spots = [1, 2, 3].map((i) => ({ at: [15 + i * 2, 5] as Pt, over: [16 + i * 2, 4] as Pt, thing: `cup${i}` }))
  const { run, until, done, said } = play([{ do: 'count', who: 'mom', spots, words: ['一', '二', '三'], label: '數' }])
  until(() => !!run.pour)
  expect(run.pour).toMatchObject({ x: 18.5, z: 4.5 })
  let lit = 0
  let was = false
  const count = () => { const on = !!run.prompt; if (on && !was) lit++; was = on; return { press: on && lit === 1 } }
  until(done, count)
  expect([lit, [...run.things]]).toEqual([3, ['cup1', 'cup2', 'cup3']])
  expect([run.prompt, run.pour]).toEqual([null, null])
  expect(run.sounds).toEqual(['pour', 'pour', 'pour'])
  expect(said.join('')).toBe('一二三')
})

it('翻開的冊子：一直留到收起來，旁邊的字可以晚一點才出現', () => {
  const { run, wait } = play([{ do: 'page', image: 'book' }, { do: 'wait', seconds: 1 }, { do: 'page', image: 'book', aside: '風很大。' }, { do: 'wait', seconds: 1 }, { do: 'page' }])
  expect(run.page).toEqual({ image: 'book', aside: '' })
  wait(1.1)
  expect(run.page).toEqual({ image: 'book', aside: '風很大。' })
  wait(1.1)
  expect(run.page).toBeNull()
})

it('站好：動了就重來，一開始還按著不算', () => {
  const { run, wait, done, said } = play([{ do: 'stance', hint: '站穩。', seconds: 2, moved: '動了。' }])
  wait(0.5, EAST)
  expect(said).toEqual([])
  wait(1.5)
  expect(run.meter).toBeCloseTo(0.75, 1)
  wait(0.1, EAST)
  expect([run.meter, said]).toEqual([0, ['動了。']])
  wait(2.1)
  expect([done(), run.meter, run.hint]).toEqual([true, null, null])
  expect(run.hero.x).toBe(5.5)
})

describe('原地對練', () => {
  const step: Step = { do: 'drill', spill: [{ do: 'flag', set: { spilled: '是' } }], clean: [{ do: 'flag', set: { spilled: '否' } }], rounds: [
    { tell: '晃過來', foe: 'swing', defend: { text: '叩' }, attack: { text: '額頭先到', bump: true, again: '又是額頭' } },
    { tell: '停在遠處', foe: 'away', defend: { text: '手好酸' }, attack: { text: '打中了' } },
    { tell: '又晃過來', foe: 'swing', defend: { text: '叩' }, attack: { text: '額頭先到', bump: true, again: '又是額頭' } },
    { tell: '轉一圈', foe: 'spin', defend: { text: '不算', redo: true }, attack: { text: '啪' } },
  ] }
  /** 照順序選，回傳每一下看到的結果。 */
  const spar = (choices: string) => {
    const game = play([step])
    const results: string[] = []
    for (const c of choices) {
      game.tick({ choice: c === 'a' ? 'attack' : 'defend' })
      results.push(game.run.drill!.result!)
      game.until(() => !game.run.drill?.choice)
    }
    return { results, spilled: game.run.flags.spilled, done: game.done() }
  }

  it('全對：不會打翻', () => {
    expect(spar('dada')).toEqual({ results: ['叩', '打中了', '叩', '啪'], spilled: '否', done: true })
  })
  it('撞兩次：第二次換一句，竹篩只翻一次；最後一回合防禦要重來', () => {
    expect(spar('adadda')).toEqual({ results: ['額頭先到', '手好酸', '又是額頭', '不算', '不算', '啪'], spilled: '是', done: true })
  })
  it('第三回合才第一次撞，說的是第一次的話', () => {
    expect(spar('daaa').results[2]).toBe('額頭先到')
  })
})

describe('賽跑', () => {
  const race: Step = { do: 'race', who: 'mom', route: [[7, 5], [40, 5]], calls: [[15, 5], [30, 5]], shout: '這邊！', until: [[38, 0], [2, 12]], ahead: '我讓你的。', behind: '我等到打瞌睡了。' }
  const setup = { run: true, cast: [{ who: 'mom', at: [7, 5] as Pt }] }

  it('一直跑就會先到', () => {
    const { run, until, done, said } = play([race], setup)
    until(done, { ...EAST, run: true })
    expect(said).toContain('這邊！')
    expect(run.floats.at(-1)?.text ?? said.at(-1)).toBe('我讓你的。')
  })

  it('轉彎時邊跑邊喊，不停下來', () => {
    const { run, until, tick, said } = play([race], setup)
    until(() => said.includes('這邊！'), { ...EAST, run: true })
    const { x } = run.actor('mom')
    tick({ ...EAST, run: true })
    expect(run.actor('mom').x).toBeGreaterThan(x + 0.08)
  })

  it('落後很多才停下來等，不會把人丟下；用走的最後聽到打瞌睡', () => {
    const { run, wait, until, done, said } = play([race], setup)
    wait(8)
    const { x } = run.actor('mom')
    expect(x - run.hero.x).toBeGreaterThan(12)
    expect(x - run.hero.x).toBeLessThan(18)
    wait(1)
    expect(run.actor('mom').x).toBe(x)
    until(done, EAST)
    until(() => said.includes('我等到打瞌睡了。') || !run.floats.length)
    expect(run.floats.map((f) => f.text)).toContain('我等到打瞌睡了。')
  })
})

describe('一張一張看的圖', () => {
  const picture = () => new Picture({ id: 'p', title: '', image: '', must: [0, 2], panels: ['一', '二', '三', '四', '款'].map((text) => ({ name: text, text, area: [0, 0, 1, 1] })) })

  it('該看的看過才能關；沒看落款，會自己移過去念完再關', () => {
    const p = picture()
    p.close()
    p.move(-1)
    expect([p.done, p.at, p.canClose]).toEqual([false, 0, false])
    p.look(2)
    p.close()
    expect([p.done, p.text]).toEqual([false, '款'])
    p.move(-1)
    expect(p.at).toBe(4)
    for (let i = 0; i < 300; i++) p.update(DT)
    expect(p.done).toBe(true)
  })

  it('落款看過了，馬上關', () => {
    const p = picture()
    for (const i of [1, 2, 3, 4]) p.look(i)
    p.close()
    expect(p.done).toBe(true)
  })
})

it('緊接著的下一關：人留在原地，場上只剩這一關有寫的人', () => {
  const first = play([{ do: 'put', who: 'mom', at: [20, 5] }], { cast: [{ who: 'mom', at: [15, 5] }, { who: 'cat', at: [30, 5] }] })
  first.run.hero.jump(12, 6)
  const { run } = play([{ do: 'wait', seconds: 1 }], { seamless: true }, first.run)
  expect([run.hero.x, run.actor('mom').x, [...run.cast.keys()]]).toEqual([12, 20.5, ['mom']])
})

describe('用搖桿走，路上站著人', () => {
  const past = (z: number, extra: Step[] = []) => {
    const { run, until } = play([...extra, { do: 'reach', zone: [[24, 0], [4, 12]] }], { hero: { who: 'me', at: [5, 5] } })
    run.hero.walker.z = run.hero.walker.prevZ = z
    let closest = Infinity
    until(() => run.request?.ask === 'next', () => { closest = Math.min(closest, run.hero.distanceTo(run.actor('mom').x, run.actor('mom').z)); return EAST })
    return closest
  }

  it('正面頂到人會自己繞過去，不會停住，也不會穿過去', () => {
    for (const z of [5.1, 5.45, 5.5, 5.55, 5.9]) expect(past(z)).toBeGreaterThan(0.6)
  })

  it('繞路時不會跨出不能去的範圍', () => {
    const { run, wait } = play([{ do: 'fence', fences: [{ zone: [[0, 5], [60, 1]], keep: true, who: 'me', text: '不行' }] }, { do: 'reach', zone: [[24, 0], [4, 12]] }])
    wait(6, EAST)
    expect(Math.floor(run.hero.z)).toBe(5)
    expect(run.hero.x).toBeLessThan(15.5)
  })
})

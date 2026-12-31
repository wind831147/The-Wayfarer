import { expect } from 'vitest'
import type { ActRun, Step } from '../../src/content/acts/index.ts'
import type { Play } from './play.ts'

/** 自動玩照關卡走的章節：只看得到玩家也看得到的東西，只用玩家也有的操作。 */
export interface Habits {
  /** 比武與對練時怎麼選。text 是畫面上的動作描述。 */
  choose?: (text: string, i: number) => 'attack' | 'defend' | 'disrupt' | 'renew'
  /** 停燈時照走不誤。 */
  reckless?: boolean
  /** 該按的時候都不按。 */
  idle?: boolean
}

const find = <K extends Step['do']>(run: ActRun, kind: K) => run.def.steps.find((s) => s.do === kind) as Extract<Step, { do: K }> | undefined
/** 分岔裡、點底下的步驟也算。 */
const steps = (list: Step[]): Step[] => list.flatMap((s) => [s, ...(s.do === 'when' ? steps([...s.then, ...(s.else ?? [])]) : []), ...(s.do === 'points' ? steps(s.points.flatMap((p) => p.steps)) : [])])
const middle = ([[x, z], [w, d]]: [[number, number], [number, number]]): [number, number] => [x + w / 2, z + d / 2]

/** 玩到 stop 成立。回傳每一關花了幾秒。 */
export async function playActs(play: Play, stop: () => boolean, { choose = () => 'attack', reckless = false, idle = false }: Habits = {}): Promise<Record<string, number>> {
  const { session, panel, pad } = play
  const spent: Record<string, number> = {}
  let asked = 0
  /** 已經走進去過的地方。 */
  const passed = new Set<object>()
  /** 選過幾次：從第一項開始輪，總會選到對的。 */
  let tried = 0
  let turn = 0
  let shown = ''
  for (let i = 0; i < 60 * 1500 && !stop(); i++) {
    const { run } = session
    if (run) {
      spent[run.def.id] = (spent[run.def.id] ?? 0) + 1 / 60
      if (play.line || run.request?.ask === 'picture') { if (i % 20 === 0) play.press('KeyE') }
      else if (run.request?.ask === 'duel') {
        const text = play.bout?.tell.text ?? ''
        // 玩家總要看一下描述才會按
        if (play.bout?.awaiting && text !== shown) { shown = text; asked = i }
        if (play.bout?.awaiting && i - asked > 40) { panel.onChoice(choose(text, i)); shown = '' }
      } else act(run, i)
    }
    play.tick()
    if (play.game.busy) await play.screen()
  }
  pad.dir = null
  pad.run = panel.holding = false
  expect(stop(), `卡在 ${session.run?.def.id}：${session.run?.goal}`).toBe(true)
  return spent

  function act(run: ActRun, i: number): void {
    pad.run = !!run.def.run
    if (run.choosing) {
      if (i % 40) return
      for (let k = 0; k < run.choosing.options.length; k++) play.press('ArrowUp')
      for (let k = tried++ % run.choosing.options.length; k > 0; k--) play.press('ArrowDown')
      play.press('KeyE')
      return
    }
    // 刷鍋：提示叫人繞圈
    if (run.hint?.text.includes('繞圈')) { turn += 0.12; pad.dir = { x: Math.cos(turn), z: Math.sin(turn) }; return }
    pad.dir = null
    if (run.drill && !run.drill.choice) panel.onChoice(choose(run.drill.tell, i))
    if (run.meter !== null) { pad.dir = null; return }
    panel.holding = run.breath ? run.breath.hold : run.prompt?.held !== undefined
    if (run.prompt && !idle && i % 15 === 0 && (!run.marks.length || run.marks.some((m) => m.near && m.must))) play.press('KeyE')
    if (!run.free || i % 12) return
    const must = run.marks.filter((m) => m.must)
    if (must.length) {
      const [x, z] = must.map((m) => m.at).sort((a, b) => run.hero.distanceTo(...a) - run.hero.distanceTo(...b))[0]
      run.tap(x + 0.5, z + 0.5)
      return
    }
    // 走動時順便能看的不看，直接往下一個地方走
    const gate = steps(run.def.steps).filter((s) => s.do === 'points' && s.until && !passed.has(s))[0] as Extract<Step, { do: 'points' }> | undefined
    if (gate) {
      const [[x, z], [w, d]] = gate.until!
      if (run.hero.x >= x && run.hero.x < x + w && run.hero.z >= z && run.hero.z < z + d) { passed.add(gate); return }
      run.tap(...middle(gate.until!))
      return
    }
    const until = (find(run, 'race') ?? find(run, 'follow'))?.until ?? find(run, 'reach')?.zone
    if (!until) return
    const leader = find(run, 'follow') && run.actor(find(run, 'follow')!.who)
    // 燈要舉起來了就站住
    if (leader && !reckless && run.ring && (run.ring.hot || run.ring.next) && run.hero.distanceTo(run.ring.x, run.ring.z) < 6.8) { run.hero.walker.stop(); return }
    if (!leader) { run.tap(...middle(until)); return }
    if (reckless || run.hero.distanceTo(leader.x, leader.z) > 2.6) run.tap(leader.x, leader.z)
    else run.hero.walker.stop()
  }
}

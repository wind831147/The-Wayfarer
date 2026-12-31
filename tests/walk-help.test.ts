import { describe, expect, it } from 'vitest'
import { ActMode } from '../src/app/modes/act.ts'
import type { Director } from '../src/app/modes/mode.ts'
import { CHARACTERS } from '../src/characters/index.ts'
import { ActRun } from '../src/content/acts/act-run.ts'
import { GameMap, MAPS, Walker } from '../src/content/maps/index.ts'
import { CHAPTERS } from '../src/content/story/index.ts'
import type { Input } from '../src/core/index.ts'
import type { ActPanel } from '../src/ui/index.ts'

/** 試玩時讓人以為卡住的地方。 */
describe('石階口', () => {
  const map = new GameMap(MAPS['wuling-town'])
  const stairs = map.stairsUp.flatMap((up, i) => (up === 'n' ? [[i % map.w, Math.floor(i / map.w)]] : []))
  const top = Math.min(...stairs.map(([, z]) => z))
  const left = Math.min(...stairs.filter(([, z]) => z === top).map(([x]) => x))

  it.each([1, 2])('站在旁邊 %i 格往下按，會自己靠過去走下石階', (far) => {
    const w = new Walker(map, [left - far, top - 1])
    for (let i = 0; i < 60 * 3; i++) w.update(1 / 60, { x: 0, z: 1 }, 4)
    expect(w.z).toBeGreaterThan(top + 1)
  })

  it('離得遠就不動，不會自己走一大段', () => {
    const w = new Walker(map, [left - 4, top - 1])
    const { x } = w
    for (let i = 0; i < 60; i++) w.update(1 / 60, { x: 0, z: 1 }, 4)
    expect(w.x).toBe(x)
  })
})

const acts = CHAPTERS.flatMap((c) => c.acts ?? [])

it('賽跑：人在終點附近卻沒踩進去，他會一直喊', () => {
  const def = acts.find((a) => a.steps.some((s) => s.do === 'race'))!
  const step = def.steps.find((s) => s.do === 'race')!
  if (step.do !== 'race') return
  const run = new ActRun({ ...def, steps: [{ ...step, until: [[0, 0], [1, 1]] }] }, {}, CHARACTERS[def.hero.who].move)
  const [x, z] = step.route.at(-1)!
  let shouts = 0
  for (let i = 0; i < 60 * 60; i++) {
    const runner = run.actor(step.who)
    // 一直跟在他旁邊
    run.hero.jump(runner.x + 1, runner.z)
    run.update(1 / 60)
    if (Math.hypot(runner.x - x - 0.5, runner.z - z - 0.5) < 0.1) shouts += run.sounds.filter((s) => s === 'shout').length
    run.sounds.length = 0
  }
  expect(shouts).toBeGreaterThan(3)
})

it('站在藥包前面，按鈕就是看藥包', () => {
  const def = acts.find((a) => a.id === 'c1-02')!
  const points = def.steps.find((s) => s.do === 'points' && s.need.includes('pack'))!
  const run = new ActRun({ ...def, cast: [], steps: [points] }, {}, CHARACTERS[def.hero.who].move)
  run.hero.jump(40.6, 9.6)
  run.update(1 / 60)
  expect(run.prompt?.label).toBe('看藥包')
})

it('對話剛結束多點的那一下，人不會走開；過一會再點就會', () => {
  const def = acts[0]
  const run = new ActRun({ ...def, cast: [], steps: [{ do: 'reach', zone: [[0, 0], [1, 1]] }] }, {}, CHARACTERS[def.hero.who].move)
  const pointer = { x: 1, y: 1 }
  const input = { stick: {}, pointer: null as typeof pointer | null, strayed: false, running: false, direction: () => null, holding: () => false }
  const [cx, cz] = run.hero.walker.cell
  const mode = new ActMode({ session: { run, walker: run.hero.walker }, field: { pick: () => ({ at: [cx - 2, cz], npc: null }) } } as unknown as Director, input as unknown as Input, { running: false, holding: false, draw: () => {} } as unknown as ActPanel)
  const tap = () => { input.pointer = pointer; mode.click(1, 1); mode.update(1 / 60); input.pointer = null; mode.update(1 / 60) }
  mode.update(1 / 60)
  mode.exit()
  tap()
  expect(run.hero.walker.following).toBe(false)
  for (let i = 0; i < 30; i++) mode.update(1 / 60)
  tap()
  expect(run.hero.walker.following).toBe(true)
})

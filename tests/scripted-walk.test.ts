import { expect, it, vi } from 'vitest'
import { ActMode } from '../src/app/modes/act.ts'
import type { Director } from '../src/app/modes/mode.ts'
import { CHARACTERS } from '../src/characters/index.ts'
import { ActRun } from '../src/content/acts/act-run.ts'
import { Actor } from '../src/content/acts/actor.ts'
import type { ActDef } from '../src/content/acts/types.ts'
import { GameMap, MAPS } from '../src/content/maps/index.ts'
import { CHAPTERS } from '../src/content/story/index.ts'
import type { Input } from '../src/core/index.ts'
import type { ActPanel } from '../src/ui/index.ts'

/** 劇情安排人走路時，整關停著等他走到。這時玩家做什麼，都不能讓他走不到。 */
const base = CHAPTERS.flatMap((c) => c.acts ?? [])[0]
const map = new GameMap(MAPS[base.map])
const from = base.hero.at
const spot = map.recipe.spawn
const act: ActDef = { ...base, cast: [], things: [], steps: [{ do: 'move', who: base.hero.who, stops: [spot], wait: true }] }

it('自動走路時手指一直碰搖桿，照樣走得到', () => {
  const run = new ActRun(act, {}, CHARACTERS[base.hero.who].move)
  const nextAct = vi.fn()
  const input = { stick: { base: { x: 1, y: 1 } }, pointer: null, strayed: true, running: false, direction: () => null, holding: () => false }
  const mode = new ActMode({ session: { run, walker: run.hero.walker }, nextAct } as unknown as Director, input as unknown as Input, { running: false, holding: false } as ActPanel)
  for (let i = 0; i < 60 * 60 && !nextAct.mock.calls.length; i++) {
    if (i % 20 === 0) mode.click(1, 1)
    mode.update(1 / 60)
  }
  expect(nextAct).toHaveBeenCalled()
  expect(run.hero.walker.cell).toEqual(spot)
})

it('路線被清掉，會重新找路走到', () => {
  const actor = new Actor(map, { who: base.hero.who, at: from })
  const arrive = vi.fn()
  actor.travel([spot], 4, arrive)
  for (let i = 0; i < 60 * 60 && !arrive.mock.calls.length; i++) {
    if (i === 10 || i === 30) actor.walker.stop()
    actor.update(1 / 60)
  }
  expect(arrive).toHaveBeenCalledOnce()
  expect(actor.walker.cell).toEqual(spot)
})

it('真的走不到也會做完，不讓整關停住', () => {
  const wall: [number, number] = [map.solid.findIndex(Boolean) % map.w, Math.floor(map.solid.findIndex(Boolean) / map.w)]
  const actor = new Actor(map, { who: base.hero.who, at: from })
  const arrive = vi.fn()
  actor.travel([wall], 4, arrive)
  for (let i = 0; i < 5; i++) actor.update(1 / 60)
  expect(arrive).toHaveBeenCalledOnce()
})

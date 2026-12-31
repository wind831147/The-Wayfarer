import { expect, it } from 'vitest'
import { CHARACTERS } from '../src/characters/index.ts'
import { ActRun } from '../src/content/acts/act-run.ts'
import { CHAPTERS } from '../src/content/story/index.ts'

/** 用搖桿的人不會找路，只會朝亮點直直推。每一關的亮點都要這樣走得到，不能被站著的人擋死。 */
const WITH_POINTS = ['c1-01b', 'c1-02', 'c1-04b', 'c1-05b', 'c1-05c']
for (const act of CHAPTERS.flatMap((c) => c.acts ?? []).filter((a) => WITH_POINTS.includes(a.id))) {
  it(`${act.id}：朝著亮點直直推，全部收得完`, () => {
    const run = new ActRun(act, {}, CHARACTERS[act.hero.who].move)
    let stood = 0
    for (let i = 0; i < 60 * 240 && run.request?.ask !== 'next'; i++) {
      if (run.request) { run.resume(); continue }
      const { hero } = run
      const near = run.marks.find((m) => m.near && m.must)
      const next = run.marks.filter((m) => m.must).sort((a, b) => hero.distanceTo(a.at[0] + 0.5, a.at[1] + 0.5) - hero.distanceTo(b.at[0] + 0.5, b.at[1] + 0.5))[0]
      const [dx, dz] = next ? [next.at[0] + 0.5 - hero.x, next.at[1] + 0.5 - hero.z] : [0, 0]
      const far = Math.hypot(dx, dz) || 1
      const press = i % 10 === 0 && (!!near || (!!run.prompt && !run.marks.length))
      const [x, z] = [hero.x, hero.z]
      run.update(1 / 60, { dir: next && !near ? { x: dx / far, z: dz / far } : null, run: false, press, hold: run.prompt?.held !== undefined, choice: run.drill && !run.drill.choice ? 'attack' : null })
      stood = next && !near && run.free && Math.hypot(hero.x - x, hero.z - z) < 1e-4 ? stood + 1 : 0
      expect(stood).toBeLessThan(30)
    }
    expect(run.request?.ask).toBe('next')
  })
}

it('支線沒做完就回到曬場：先把它做完，1-8 才開始', () => {
  const act = CHAPTERS.flatMap((c) => c.acts ?? []).find((a) => a.id === 'c1-08')!
  const run = new ActRun(act, { c1_bead: '進行中', c1_wok: '有', c1_fact_field: '有', c1_day_luo: '有' }, CHARACTERS[act.hero.who].move)
  let gathered = false
  for (let i = 0; i < 60 * 120 && !gathered; i++) {
    if (run.request) { run.resume(); continue }
    const mark = run.marks.find((m) => m.must)
    if (mark && i % 10 === 0) run.tap(mark.at[0] + 0.5, mark.at[1] + 0.5)
    if (run.goal === '把算盤珠還給羅嬸') expect(run.cast.has('fang')).toBe(false)
    run.update(1 / 60, { dir: null, run: false, press: i % 10 === 0, hold: false, choice: null, pick: run.choosing ? run.choosing.options.length - 1 : null })
    gathered = run.goal === '到茶焙，把話說清楚'
  }
  expect(gathered).toBe(true)
  expect(run.flags).toMatchObject({ c1_bead: '答應', c1_bead_back: '有' })
  expect([run.cast.get('he')!.x, run.cast.get('he')!.z].map(Math.floor)).toEqual([36, 36])
})

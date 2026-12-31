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

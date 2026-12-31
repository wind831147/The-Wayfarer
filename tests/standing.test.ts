import { expect, it } from 'vitest'
import { CHARACTERS } from '../src/characters/index.ts'
import { ActRun, type Actor } from '../src/content/acts/index.ts'
import { CHAPTERS } from '../src/content/story/index.ts'

/** 鏡頭從南邊看過來：同一直行、站在南邊一點的人，會把後面那個人整個蓋住。 */
const covers = (front: Actor, back: Actor) => Math.abs(front.x - back.x) < 0.8 && front.z > back.z && front.z - back.z < 2.5

it.each([['c1-08', {}], ['c1-08b', {}], ['c1-11', {}]])('%s：說話的人與主角不會被別人擋在後面', (id, flags) => {
  const act = CHAPTERS.flatMap((c) => c.acts ?? []).find((a) => a.id === id)!
  const run = new ActRun(act, flags, CHARACTERS[act.hero.who].move)
  const hidden: string[] = []
  const gates = act.steps.flatMap((s) => (s.do === 'points' && s.until ? [s.until] : []))
  for (let i = 0; i < 60 * 240 && run.request?.ask !== 'next'; i++) {
    if (run.request?.ask === 'say') {
      const speaking = run.request.passage
      const here = [run.hero, ...run.cast.values()]
      // 說話的人，還有這一關的主角
      for (const who of here.filter((a) => a === run.hero || speaking.lines.some((l) => l.speaker === a.who))) {
        const front = here.find((a) => a !== who && covers(a, who))
        if (front) hidden.push(`${speaking.id}：${front.who} 擋住 ${who.who}`)
      }
    }
    if (run.request) { run.resume(); continue }
    const next = run.marks.find((m) => m.must)
    if (next) run.hero.jump(next.at[0] + 0.5, next.at[1] + 0.5)
    else if (run.free && gates.length) { const [[x, z], [w, d]] = gates.shift()!; run.hero.jump(x + w / 2, z + d / 2) }
    run.update(1 / 60, { dir: null, run: false, press: i % 20 === 0, hold: false, choice: null, pick: run.choosing && i % 40 === 0 ? Math.floor(i / 40) % run.choosing.options.length : null })
  }
  expect(run.request?.ask).toBe('next')
  expect(hidden).toEqual([])
})

import { describe, expect, it } from 'vitest'
import { CHARACTERS } from '../src/characters/index.ts'
import { ActRun, type Flags } from '../src/content/acts/index.ts'
import { CHAPTERS } from '../src/content/story/index.ts'
import { start } from './support/play.ts'

const def = CHAPTERS[0].acts!.find((a) => a.id === 'c1-06')!
const AFTER: Flags = { c1_noon: '有', c1_wok: '有', c1_fact_field: '有', c1_day_luo: '有', got_whistle: '有' }

/** 走到某個人旁邊跟他說話，選項照 picks 依序選。回傳聽到的段落與看過的選項。 */
function visit(run: ActRun, who: string, picks: string[] = []) {
  const [heard, seen]: [string[], string[][]] = [[], []]
  const to = run.actor(who)
  run.hero.jump(to.x, to.z + 1.2)
  run.update(1 / 60)
  const go = (press: boolean, pick: number | null = null) => run.update(1 / 60, { dir: null, run: false, press, hold: false, choice: null, pick })
  go(true)
  /** 選項出來多久了；剛出來按的不算。 */
  let shown = 0
  for (let i = 0; i < 60 * 60 && !(run.free && !run.choosing && i > 60); i++) {
    if (run.request?.ask === 'say') { heard.push(run.request.passage.id); run.resume(); continue }
    shown = run.choosing ? shown + 1 : 0
    if (run.choosing && shown > 30) {
      shown = 0
      const texts = run.choosing.options.map((o) => o.text)
      seen.push(texts)
      const want = picks.shift()
      expect(texts).toContain(want)
      go(false, texts.indexOf(want!))
    } else go(!!run.prompt && !run.free && i % 20 === 0)
  }
  return { heard, seen }
}
const begin = (flags: Flags) => new ActRun(def, flags, CHARACTERS.yu.move)

describe('少一顆珠', () => {
  it.each([
    ['把竹哨給他', '竹哨', { c1_whistle: '給豆子', got_whistle: '' }],
    ['答應帶他進城', '答應', { got_whistle: '有' }],
  ])('%s：換到珠子，還給羅嬸', (pick, way, more) => {
    const run = begin(AFTER)
    expect(visit(run, 'luo', ['先查甕的事']).heard).toEqual(['c1-06-bead'])
    // 之後隨時可以再接，不用再聽一次
    expect(visit(run, 'luo', ['去找']).heard).toEqual([])
    expect(run.flags.c1_bead).toBe('進行中')
    const swap = visit(run, 'dou', ['出三文錢買', '說這是別人的', pick])
    expect(swap.heard.slice(0, 3)).toEqual(['c1-06-dart', 'c1-06-bead-1', 'c1-06-bead-2'])
    expect(visit(run, 'luo').heard).toEqual(['c1-06-bead-back'])
    expect(run.flags).toMatchObject({ c1_bead: way, ...more })
  })
})

it('三件事都問完，目標換成走走，不會空著，也不會還叫人去問', () => {
  const run = begin({ ...AFTER, c1_fact_open: '有', c1_sheet: '3' })
  expect(run.goal).not.toBe('')
  visit(run, 'bo', ['墳裡是誰？', '就問到這裡'])
  for (let i = 0; i < 60; i++) run.update(1 / 60)
  expect([run.flags.c1_fact_graves, run.goal]).toEqual(['有', '在村裡走走'])
})

describe('程伯的三張契約', () => {
  it('可以先離開去問，回來從同一張接著認', () => {
    const run = begin(AFTER)
    visit(run, 'bo', ['蔡順', '先去問問他們'])
    expect(run.flags.c1_sheet).toBe('1')
    expect(run.page).toBeNull()
    const { seen } = visit(run, 'bo', ['溫老爹', '方大', '墳裡是誰？', '就問到這裡'])
    expect(seen[0]).toContain('溫老爹')
    // 還沒問到墳裡是誰，不能走
    expect(seen[2]).not.toContain('就問到這裡')
    expect(run.flags.c1_fact_graves).toBe('有')
  })

  it('選錯三次，正解前面多一個小點', () => {
    const run = begin(AFTER)
    const hints: boolean[] = []
    const to = run.actor('bo')
    run.hero.jump(to.x, to.z + 1.2)
    let wrong = 0
    for (let i = 0; i < 60 * 30 && wrong < 4; i++) {
      if (run.request) { run.resume(); continue }
      const pick = run.choosing && i % 30 === 0 ? 0 : null
      if (pick !== null) { wrong++; hints.push(run.choosing!.options.find((o) => o.text === '蔡順')!.hint) }
      run.update(1 / 60, { dir: null, run: false, press: i % 20 === 0, hold: false, choice: null, pick })
    }
    expect(hints).toEqual([false, false, false, true])
  })
})

it('問到一件就存檔；中途離開再回來，不用重問', async () => {
  const play = start({ chapter: 'wuling', act: 'c1-06', flags: AFTER })
  await play.resume()
  const run = play.session.run!
  run.flags.c1_fact_open = '有'
  run.kept = { ...run.flags }
  play.tick()
  expect(play.written.at(-1)!.flags.c1_fact_open).toBe('有')
  const again = begin(play.written.at(-1)!.flags)
  again.update(1 / 60)
  expect(again.marks.filter((m) => m.must)).toHaveLength(1)
  expect(again.goal).toBe('去問羅嬸、麻叔、程伯')
})

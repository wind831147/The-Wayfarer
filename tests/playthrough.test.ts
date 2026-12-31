import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { CHAPTERS } from '../src/content/story/index.ts'
import { start, steadyLuck } from './support/play.ts'

beforeEach(steadyLuck)
afterEach(() => { vi.restoreAllMocks() })

it('正式內容的第一章，可以從標題自動走完，主線劇情沒有漏掉或顛倒', async () => {
  const [first] = CHAPTERS
  const play = start()
  await play.begin()
  const { map } = play.session.tour
  play.game.setAuto(true)
  await play.until(() => play.session.tour.map !== map) // 換了地圖，就是走出第一章
  // 只看主線：進場 → 頭目戰前 → 戰勝 → 離開；同一個時機有好幾種版本，播到哪一種都算。支線、景點、其他敵人的段落多少都可以
  const main = first.beats.filter(({ trigger }) => trigger.on === 'enter' || trigger.on === 'exit' || ('enemy' in trigger && trigger.enemy === first.boss))
  const moments = (ids: Iterable<string>) => [...new Set([...ids].flatMap((id) => main.find((b) => b.id === id)?.trigger.on ?? []))]
  const all = moments(main.map((b) => b.id))
  expect(moments(play.session.story.seen)).toEqual(['enter', 'battle', 'win', 'exit'].filter((on) => all.some((m) => m === on)))
})

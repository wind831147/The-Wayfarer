import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CHAPTERS } from '../src/content/story/index.ts'
import { playActs } from './support/bot.ts'
import { start, steadyLuck } from './support/play.ts'

beforeEach(steadyLuck)
afterEach(() => { vi.restoreAllMocks() })

const { acts } = CHAPTERS[0]
/** 照順序播過的對白 id，不重複。 */
const heard = (play: ReturnType<typeof start>) => {
  const ids: string[] = []
  return { ids, note: () => { const id = play.line?.split(':')[0]; if (id && ids.at(-1) !== id) ids.push(id) } }
}
/** 看懂了動作描述的人：手拉到最後面，下一回合才擋。 */
const careful = () => {
  let warned = false
  return (text: string): 'attack' | 'defend' => {
    const block = warned
    warned = text.includes('往後拉')
    return block ? 'defend' : 'attack'
  }
}

describe('第一章・霧嶺村', () => {
  it('可以從標題一路玩到結束畫面，再回到標題', async () => {
    const play = start()
    await play.begin()
    const log = heard(play)
    const spent = await playActs(play, () => { log.note(); return !!play.curtain }, { choose: careful() })
    expect(Object.keys(spent)).toEqual(acts!.map((a) => a.id))
    expect(play.curtain).toBe('第一章　霧嶺村　試玩到這裡')
    const main = ['c1-01-a', 'c1-01-b', 'c1-01-c', 'c1-02-a', 'c1-02-b', 'c1-03-a', 'c1-03-b', 'c1-03-c', 'c1-03-d', 'c1-03-d2']
    expect(log.ids.filter((id) => main.includes(id))).toEqual(main)
    const saved = play.written.at(-1)!
    expect(saved.act).toBe(acts!.at(-1)!.id)
    expect(saved.flags).toMatchObject({ c1_promise_names: '有', c1_first_result: '贏', got_chart: '有' })
    play.ending.onLeave()
    await play.screen()
    expect(play.curtain).toBeNull()
  }, 30_000)

  it('停燈時照走不誤、比武一直防禦，也走得到最後', async () => {
    const play = start()
    await play.begin()
    // 對練的最後一回合只有攻擊才算
    await playActs(play, () => !!play.curtain, { choose: (text) => (text.includes('轉了一圈') ? 'attack' : 'defend'), reckless: true })
    expect(play.written.at(-1)!.flags.c1_first_result).toBe('輸')
  }, 30_000)

  it.each([['全打對', '否', ['好險。', '一片、兩片……算了，一把。']], ['撞到額頭', '是', ['一片、兩片……算了，一把。']]] as const)('對練%s，都要撿一次茶葉', async (_, spilled, words) => {
    const play = start({ chapter: 'wuling', act: 'c1-02', flags: {} })
    await play.resume()
    const said: string[] = []
    const right = (text: string) => (/晃過來|又晃/.test(text) ? 'defend' : 'attack') as 'attack' | 'defend'
    await playActs(play, () => {
      for (const f of play.session.run?.floats ?? []) if (['好險。', '一片、兩片……算了，一把。'].includes(f.text) && !said.includes(f.text)) said.push(f.text)
      return play.session.run?.def.id === 'c1-03'
    }, { choose: spilled === '否' ? right : () => 'attack' })
    expect([play.session.run!.flags.c1_spilled, said]).toEqual([spilled, words])
  }, 30_000)

  it.each(acts!.map((a) => a.id))('從 %s 的開頭接著玩，走得到最後', async (act) => {
    const play = start({ chapter: 'wuling', act, flags: { c1_spilled: '是', c1_first_result: '輸' } })
    await play.resume()
    expect(play.session.run!.def.id).toBe(act)
    await playActs(play, () => !!play.curtain)
  }, 30_000)
})

it('暫定的四季還能從開發網址走完春天', async () => {
  const index = CHAPTERS.findIndex((c) => c.mapId === 'spring')
  const spring = CHAPTERS[index]
  const play = start()
  play.game.load(index)
  const { map } = play.session.tour
  play.game.setAuto(true)
  await play.until(() => play.session.tour.map !== map) // 換了地圖，就是走出這一章
  // 只看主線：頭目戰前 → 戰勝 → 離開；同一個時機有好幾種版本，播到哪一種都算
  const main = spring.beats.filter(({ trigger }) => trigger.on === 'exit' || ('enemy' in trigger && trigger.enemy === spring.boss))
  const moments = (ids: Iterable<string>) => [...new Set([...ids].flatMap((id) => main.find((b) => b.id === id)?.trigger.on ?? []))]
  expect(moments(play.session.story.seen)).toEqual(['battle', 'win', 'exit'])
})

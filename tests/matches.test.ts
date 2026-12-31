import { describe, expect, it } from 'vitest'
import { type Battle, BattleScene, type Command, matchBattle } from '../src/battle/index.ts'
import { CHARACTERS, MATCHES } from '../src/characters/index.ts'
import { ActRun, BREATH } from '../src/content/acts/index.ts'
import { createRng } from '../src/core/index.ts'

const open = (id: string, rng: () => number = () => 0.5) => matchBattle(CHARACTERS.yu8, CHARACTERS.ch9, MATCHES[id], rng)
/** 看懂動作的玩家：受傷先調息，架著或往後拉就搶先出手。 */
const read = (b: Battle): Command => {
  if (b.intent === 'heavy') return 'defend'
  if (b.can('renew') && b.hero.hp < b.hero.stats.hp / 2) return 'renew'
  if (b.intent === 'strike' || b.intent === 'open') return 'attack'
  return b.can('disrupt') ? 'disrupt' : b.intent === 'brace' ? 'defend' : 'attack'
}
const winRate = (id: string, policy: (b: Battle) => Command, runs = 1500) => {
  let wins = 0
  for (let seed = 1; seed <= runs; seed++) {
    const b = open(id, createRng(seed))
    while (!b.result) b.act(policy(b))
    if (b.result === 'win') wins++
  }
  return wins / runs
}

describe('長大以後的比武', () => {
  it('十六歲後半場不寫字：看懂一定贏；隨便打、快倒了才調息也多半贏；只按同一招贏不了', () => {
    const careless = (b: Battle): Command => (b.hero.hp >= b.hero.stats.hp * 0.45 && b.can('surge') ? 'surge' : b.hero.hp < b.hero.stats.hp * 0.45 && b.can('renew') ? 'renew' : 'attack')
    expect(winRate('cheng-16b', read)).toBeGreaterThan(0.97)
    expect(winRate('cheng-16b', careless)).toBeGreaterThan(0.75)
    for (const c of ['attack', 'surge'] as const) expect(winRate('cheng-16b', (b) => (b.can(c) ? c : 'attack'))).toBeLessThan(0.1)
  })

  it.each(['cheng-10', 'cheng-13'])('%s：看懂動作一定贏，一直按攻擊贏的不到一半，但還有機會', (id) => {
    expect(winRate(id, read)).toBeGreaterThan(0.97)
    expect(winRate(id, () => 'attack')).toBeLessThan(0.5)
    expect(winRate(id, () => 'attack')).toBeGreaterThan(0.2)
  })

  it.each(['digger', 'cheng-19'])('%s：看懂一定贏，隨便打也多半贏，只按攻擊贏不了', (id) => {
    const careless = (b: Battle): Command => (b.hero.hp >= b.hero.stats.hp * 0.45 && b.can('surge') ? 'surge' : b.hero.hp < b.hero.stats.hp * 0.45 && b.can('renew') ? 'renew' : 'attack')
    expect(winRate(id, read)).toBeGreaterThan(0.97)
    expect(winRate(id, careless)).toBeGreaterThan(0.75)
    expect(winRate(id, () => 'attack')).toBeLessThan(0.1)
  })

  it('竹竿一定會斷：打到一半斷一次，還沒斷就輸了也會斷', () => {
    for (const policy of [read, (): Command => 'attack', (): Command => 'defend']) {
      const b = open('digger')
      let snaps = 0
      while (!b.result) snaps += b.act(policy(b)).filter((e) => e.kind === 'snap').length
      expect(snaps).toBe(1)
    }
  })

  it('每一場只出現當時會的指令，開場的體力與氣照規格', () => {
    expect(open('cheng-10').commands).toEqual(['attack', 'defend'])
    expect(open('cheng-13').commands).toEqual(['attack', 'defend', 'disrupt'])
    const b = open('cheng-16b')
    expect([b.commands, b.hero.hp, b.qi]).toEqual([['attack', 'defend', 'surge', 'disrupt', 'renew'], 36, 3])
  })

  it('沉手比攻擊重，照樣會被架住', () => {
    const dealt = (c: Command, intent: Battle['intent']) => {
      const b = open('cheng-16b')
      b.intent = intent
      const hit = b.act(c).find((e) => e.kind === 'hit' && e.by === 'hero')
      return { damage: hit?.kind === 'hit' ? hit.damage : 0, qi: b.qi }
    }
    expect(dealt('surge', 'strike').damage).toBeGreaterThan(dealt('attack', 'strike').damage * 1.5)
    expect(dealt('surge', 'strike').qi).toBe(1)
    expect(dealt('surge', 'brace').damage).toBeLessThan(dealt('attack', 'strike').damage)
  })

  it('寫招名、打中停一下的演出用在每一場不寫字的比武', () => {
    const play = (id: string) => {
      const scene = new BattleScene(open(id))
      const seen: string[] = []
      scene.onMove = (_, name) => seen.push(name)
      scene.onStrike = ({ by, big }) => seen.push(`${by}${big ? '重' : ''}`)
      scene.command('disrupt')
      while (!scene.awaiting && !scene.finished) scene.update(1 / 60, false)
      return seen
    }
    for (const id of ['cheng-13', 'cheng-16b']) expect(play(id).slice(0, 2)).toEqual(['破勢', 'hero重'])
  })

  it('時間到就停，比剩下的比例；沒有人倒下', () => {
    const b = open('cheng-10')
    let last = b.act('defend')
    while (!b.result) last = b.act('defend')
    expect([b.round, last.at(-1)]).toEqual([9, { kind: 'end', result: 'lose', called: true }])
    const scene = new BattleScene(open('cheng-16'))
    while (!scene.finished) {
      if (scene.awaiting) scene.command('attack')
      scene.update(1 / 60, false)
      expect(scene.pose('hero').stance).not.toBe('down')
    }
  })

  it('破勢與調息有自己的結果句', () => {
    const say = (id: string, c: Command) => {
      const scene = new BattleScene(open(id))
      scene.command(c)
      while (!scene.awaiting && !scene.tell.result) scene.update(1 / 60, false)
      return scene.tell.text
    }
    expect(say('cheng-13', 'disrupt')).toBe('搶先一步，竹竿被挑開！')
    expect(say('cheng-16b', 'renew')).toBe('吸……吐……。（體力回來了。）')
  })
})

describe('慢慢吸', () => {
  const breathe = (hold: (run: ActRun) => boolean, seconds: number) => {
    const run = new ActRun({ id: 't', title: '', map: 'wuling-town', tone: 'qing', hero: { who: 'yu', at: [28, 40] }, cast: [], steps: [{ do: 'breathe', times: 3 }] }, {}, { walk: 4, run: 7 })
    let t = 0
    for (; t < seconds && !run.request; t += 1 / 60) run.update(1 / 60, { dir: null, run: false, press: false, hold: hold(run), choice: null })
    return { t, done: run.request?.ask === 'next', count: run.breath?.done }
  }
  it('跟著圓圈做三次就過', () => {
    const r = breathe((run) => !!run.breath?.hold, 60)
    expect(r.done).toBe(true)
    expect(r.t).toBeCloseTo(3 * (BREATH.grow + BREATH.shrink), 0)
  })
  it('慢半拍也算；一直按著或都不按就不算', () => {
    const late: boolean[] = []
    expect(breathe((run) => { late.push(!!run.breath?.hold); return late.at(-30) ?? false }, 40).done).toBe(true)
    expect(breathe(() => true, 30).count).toBe(0)
    expect(breathe(() => false, 30).count).toBe(0)
  })
})

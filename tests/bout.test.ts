import { describe, expect, it } from 'vitest'
import { Battle, type BattleEvent, BattleScene, type Command, type Side } from '../src/battle/index.ts'
import { CHARACTERS } from '../src/characters/index.ts'
import { createRng } from '../src/core/index.ts'

const { yu8, ch9 } = CHARACTERS
const fixed = () => 0.5
const bout = (rng: () => number = fixed) => new Battle(yu8, ch9, rng)

/** 這一回合 by 打出多少傷害。 */
const hurt = (events: BattleEvent[], by: Side) => events.reduce((n, e) => n + (e.kind === 'hit' && e.by === by ? e.damage : 0), 0)

/** 照打法打完很多場。 */
function simulate(policy: (b: Battle, hurt: number) => Command, runs = 4000) {
  let [wins, rounds, left] = [0, 0, 0]
  for (let seed = 0; seed < runs; seed++) {
    const b = bout(createRng(seed))
    let hurt = 0
    while (!b.result) {
      const { intent } = b
      const c = policy(b, hurt)
      b.act(c)
      if (intent === 'heavy' && c !== 'defend') hurt++
    }
    rounds += b.round
    if (b.result === 'win') { wins++; left += b.hero.hp / b.hero.stats.hp }
  }
  return { win: wins / runs, rounds: rounds / runs, left: left / Math.max(1, wins) }
}

describe('比武的規則', () => {
  it('只有攻擊與防禦，主角先手，沒有看破', () => {
    const b = bout()
    expect(b.commands).toEqual(['attack', 'defend'])
    expect(b.act('flee')).toEqual([])
    expect(b.act('attack').map((e) => (e.kind === 'hit' ? e.by : e.kind))).toEqual(['hero', 'enemy'])
    b.phase = 1
    b.intent = 'heavy'
    expect(b.act('defend').map((e) => e.kind)).toEqual(['guard', 'hit'])
    expect(b.insight).toBe(false)
  })

  it('開場的普攻最多兩回合：第二回合他退半步、不出手，第三回合一定往後拉', () => {
    for (const c of ['attack', 'defend']) {
      const b = bout()
      expect(b.act(c).at(-1)?.kind).toBe('hit')
      const hp = b.hero.hp
      expect(b.act(c).at(-1)?.kind).toBe('phase')
      expect([b.hero.hp, b.intent]).toEqual([hp, 'charge'])
    }
  })

  it('接住重擊，他下一回合站不穩：不出手，挨的那一下重很多，之後從頭往後拉', () => {
    const b = bout()
    const plain = hurt(b.act('attack'), 'hero')
    b.act('attack')
    b.act('attack')
    expect(b.intent).toBe('heavy')
    b.act('defend')
    expect(b.intent).toBe('open')
    const events = b.act('attack')
    expect(events.map((e) => (e.kind === 'hit' ? e.by : e.kind))).toEqual(['hero'])
    expect(hurt(events, 'hero')).toBeGreaterThan(plain * 2.5)
    expect(b.intent).toBe('charge')
  })

  it('沒接住重擊：先被撞飛，自己那一下沒打到', () => {
    const b = bout()
    b.intent = 'heavy'
    const hp = b.enemy.hp
    const events = b.act('attack')
    expect(events.map((e) => (e.kind === 'hit' ? e.by : e.kind))).toEqual(['enemy'])
    expect([b.enemy.hp, b.intent]).toEqual([hp, 'strike'])
  })

  it('第三次挨重擊，傷害減半；防住的不算一次', () => {
    const b = bout()
    b.hero.hp = b.hero.stats.hp = 9999
    b.phase = 1
    const hits: number[] = []
    for (const c of ['attack', 'defend', 'attack', 'attack'] as const) {
      b.intent = 'heavy'
      b.enemy.hp = 20
      const hit = b.act(c).find((e) => e.kind === 'hit' && e.by === 'enemy')!
      if (hit.kind === 'hit') hits.push(hit.damage)
    }
    expect(hits[2]).toBe(hits[0])
    expect(hits[3]).toBeCloseTo(hits[0] / 2, -0.5)
  })

  it('第二十回合還沒分出勝負，他喊停，算他贏', () => {
    const b = bout()
    b.hero.hp = b.hero.stats.hp = 9999
    for (let i = 0; i < 19; i++) b.act('defend')
    expect(b.result).toBeNull()
    expect(b.act('defend').at(-1)).toEqual({ kind: 'end', result: 'lose', called: true })
  })
})

describe('比武的平衡，對照規格的試算', () => {
  const read = (b: Battle) => (b.intent === 'heavy' ? 'defend' : 'attack')
  it('看動作打：幾乎都贏，而且比一直攻擊少三回合以上', () => {
    const [seen, mash] = [simulate(read), simulate(() => 'attack')]
    expect(seen.win).toBeGreaterThan(0.95)
    expect(seen.left).toBeGreaterThan(0.6)
    expect(mash.rounds - seen.rounds).toBeGreaterThan(3)
  })
  it('一直按攻擊：輸的比贏的多', () => {
    const r = simulate(() => 'attack')
    expect(r.win).toBeGreaterThan(0.35)
    expect(r.win).toBeLessThan(0.45)
  })
  it('挨一次就學會，一定贏；挨兩次才學會，六七成會贏', () => {
    expect(simulate((b, hurt) => (hurt < 1 ? 'attack' : read(b))).win).toBeGreaterThan(0.95)
    const r = simulate((b, hurt) => (hurt < 2 ? 'attack' : read(b)))
    expect(r.win).toBeGreaterThan(0.55)
    expect(r.win).toBeLessThan(0.75)
  })
  it('一直防太早：多半會輸，輸之前看過兩、三次往後拉', () => {
    const r = simulate((b) => (b.intent === 'charge' ? 'defend' : 'attack'))
    expect(r.win).toBeLessThan(0.3)
  })
})

describe('比武的演出', () => {
  /** 照順序按，記下每一回合看到的動作、結果與喊話。 */
  function watch(choices: Command[], prepare: (b: Battle) => void = () => {}) {
    const b = bout()
    prepare(b)
    const scene = new BattleScene(b)
    const shouts: string[] = []
    const lines: string[] = []
    scene.onShout = (t) => { shouts.push(t) }
    scene.update(1 / 60, false)
    for (const c of choices) {
      lines.push(scene.tell.text)
      scene.command(c)
      let shown = 0
      for (let i = 0; i < 1200 && !scene.awaiting && !scene.finished; i++) {
        scene.update(1 / 60, false)
        if (scene.tell.result && scene.tell.text) shown += 1 / 60
        if (scene.tell.result && scene.tell.text && lines.at(-1) !== scene.tell.text) lines.push(scene.tell.text)
      }
      // 結果那句話要看得完
      expect(shown).toBeGreaterThan(1.4)
    }
    return { scene, shouts, lines }
  }

  it('出手到結果出來之前，還看得到他剛才的動作，不留白', () => {
    const { scene } = watch([])
    scene.command('attack')
    let blank = 0
    while (!scene.awaiting) {
      scene.update(1 / 60, false)
      if (!scene.tell.text) blank++
      if (!scene.tell.result) expect(scene.tell.text).toBe('腳先動了')
    }
    expect(blank).toBe(0)
  })

  it('輪到玩家時寫動作，打完寫結果；變招那回合寫他退了半步', () => {
    expect(watch(['attack', 'defend']).lines).toEqual(['腳先動了', '兩根竹竿撞在一起。', '腳先動了', '他退了半步。'])
    expect(watch(['defend']).lines).toEqual(['腳先動了', '擋住了。不太痛。'])
  })

  it('接住以後看得到他站不穩，打下去說得出這一下很重', () => {
    const { lines } = watch(['attack', 'attack', 'attack', 'defend', 'attack'])
    expect(lines.slice(6)).toEqual(['整個人壓過來', '接住了！手麻，人沒倒。', '撲得太用力，還沒站穩', '結結實實打中了！他根本沒得擋。'])
  })

  it('打倒他的那一下寫贏的話；被打倒的那一下不寫自己沒事', () => {
    const last = (c: Command, prepare: (b: Battle) => void) => watch([c], (b) => { b.phase = 1; prepare(b) }).lines.at(-1)
    for (const intent of ['strike', 'charge', 'open'] as const) expect(last('attack', (b) => { b.intent = intent; b.enemy.hp = 1 })).toBe('這一下他沒躲開，一屁股坐到地上！')
    expect(last('attack', (b) => { b.intent = 'strike'; b.hero.hp = 1 })).toBe('沒力氣擋了，一屁股坐到地上。')
    expect(last('defend', (b) => { b.intent = 'heavy'; b.hero.hp = 1 })).toBe('沒力氣擋了，一屁股坐到地上。')
    expect(last('attack', (b) => { b.intent = 'heavy'; b.hero.hp = b.enemy.hp = 1 })).toBe('來不及——整個人被撞飛！')
  })

  it('對手站的位置跟著動作走：腳先動了一定往前，往後拉一定往後', () => {
    const { scene } = watch(['attack'])
    const rest = () => { for (let i = 0; i < 60; i++) scene.update(1 / 60, false); return scene.pose('enemy').x }
    expect(scene.intent).toBe('strike')
    expect(rest()).toBeGreaterThan(0.3)
    scene.command('attack')
    while (!scene.awaiting) scene.update(1 / 60, false)
    expect(scene.intent).toBe('charge')
    expect(rest()).toBeLessThan(-0.2)
  })

  it('喊話：開打、第一次往後拉、太早防禦兩種、挨重擊、被防住', () => {
    const { shouts, lines } = watch(['defend', 'attack', 'attack', 'attack', 'defend', 'defend'], (b) => {
      b.phase = 1
      b.intent = 'charge'
      b.hero.hp = b.hero.stats.hp = 999
      b.enemy.hp = b.enemy.stats.hp = 999
    })
    expect(lines.slice(0, 4)).toEqual(['手往後拉，吸了一口氣', '他還沒出手。手還拉在後面。', '整個人壓過來', '來不及——整個人被撞飛！'])
    expect(shouts).toEqual(['看好了！', '喂，我還沒出手耶。', '你怎麼不擋！', '這招我練了一早上！', '我舉這麼高，你等我下來再擋啊！', '……你怎麼知道？'])
  })
})

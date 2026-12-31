import { describe, expect, it } from 'vitest'
import { Battle, BattleScene, type Command } from '../src/battle/index.ts'
import { CHARACTERS } from '../src/characters/index.ts'
import { createRng } from '../src/core/index.ts'

const { yu8, ch9 } = CHARACTERS
const fixed = () => 0.5
const bout = (rng: () => number = fixed) => new Battle(yu8, ch9, rng)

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
    b.intent = 'heavy'
    expect(b.act('defend').map((e) => e.kind)).toEqual(['guard', 'hit'])
    expect(b.insight).toBe(false)
  })

  it('體力剩七成五就變招，那一回合他不出手，下一回合才往後拉', () => {
    const b = bout()
    const seen: string[] = []
    while (b.phase === 0) seen.push(b.act('attack').map((e) => (e.kind === 'hit' ? e.by : e.kind)).join())
    expect(b.enemy.hp / b.enemy.stats.hp).toBeLessThanOrEqual(0.75)
    expect(seen.at(-1)).toBe('hero,phase')
    expect(b.intent).toBe('charge')
  })

  it('一直防禦也看得到變招：第六回合起一定開始，那一回合一樣不出手', () => {
    const b = bout()
    for (let i = 0; i < 5; i++) expect(b.act('defend').at(-1)?.kind).toBe('hit')
    const hp = b.hero.hp
    expect(b.act('defend').map((e) => e.kind)).toEqual(['guard', 'phase'])
    expect([b.hero.hp, b.intent]).toEqual([hp, 'charge'])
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
    expect(b.act('defend').at(-1)).toEqual({ kind: 'end', result: 'lose' })
  })
})

describe('比武的平衡，對照規格的試算', () => {
  it('看動作打：全贏，剩一半左右，不拖', () => {
    const r = simulate((b) => (b.intent === 'heavy' ? 'defend' : 'attack'))
    expect(r.win).toBeGreaterThan(0.99)
    expect(r.left).toBeGreaterThan(0.4)
    expect(r.rounds).toBeLessThan(13)
  })
  it('只按攻擊也會贏，但很慘', () => {
    const r = simulate(() => 'attack')
    expect(r.win).toBeGreaterThan(0.9)
    expect(r.left).toBeLessThan(0.3)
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
    const { lines } = watch(['attack', 'defend', 'attack'], (b) => { b.enemy.hp = 44 })
    expect(lines.slice(0, 4)).toEqual(['腳先動了', '兩根竹竿撞在一起。', '腳先動了', '擋住了。不太痛。'])
    expect(lines.slice(4)).toEqual(['腳先動了', '他退了半步。'])
  })

  it('喊話：開打、第一次往後拉、太早防禦兩種、挨重擊、被防住', () => {
    const { shouts, lines } = watch(['defend', 'attack', 'attack', 'defend', 'defend'], (b) => {
      b.phase = 1
      b.intent = 'charge'
      b.hero.hp = b.hero.stats.hp = 999
      b.enemy.hp = b.enemy.stats.hp = 999
    })
    expect(lines.slice(0, 4)).toEqual(['手往後拉，吸了一口氣', '他還沒出手。手還拉在後面。', '整個人壓過來', '來不及——整個人被撞飛！'])
    expect(shouts).toEqual(['看好了！', '喂，我還沒出手耶。', '你怎麼不擋！', '這招我練了一早上！', '我舉這麼高，你等我下來再擋啊！', '……你怎麼知道？'])
  })
})

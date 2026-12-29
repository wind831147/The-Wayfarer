import { describe, expect, it } from 'vitest'
import { CHARACTERS } from '../src/content/characters.ts'
import { CHAPTERS } from '../src/content/story.ts'
import { createRng } from '../src/core/random.ts'
import { Battle, readTheEnemy, type Command } from '../src/game/battle.ts'
import { Progress } from '../src/game/progress.ts'
import type { CharacterDef } from '../src/content/types.ts'

const { hero } = CHARACTERS
const boss = CHARACTERS['bloom-armor']
const fixed = () => 0.5

function start(def: CharacterDef = boss, hp = 9999) {
  const p = new Progress(hero)
  return new Battle(hero, def, fixed, { stats: { ...p.stats, hp }, hp, skills: ['disrupt'] })
}

describe('頭目招式', () => {
  it('照固定順序循環', () => {
    const b = start({ ...boss, stats: { ...boss.stats, hp: 1e6 } })
    const seen: string[] = []
    for (let i = 0; i < 10; i++) {
      seen.push(b.intent)
      b.act('defend')
    }
    expect(seen).toEqual([...boss.phases![0].pattern, ...boss.phases![0].pattern])
  })

  it('打斷蓄力會連後面的重擊一起取消；打斷重擊只取消一次', () => {
    const def = { ...boss, stats: { ...boss.stats, hp: 1e6 }, phases: [{ from: 1, pattern: ['charge', 'heavy', 'heavy', 'strike'] as const }] } as unknown as CharacterDef
    const a = start(def)
    a.qi = 5
    a.act('disrupt')
    expect(a.intent).toBe('strike')
    const b = start(def)
    b.qi = 5
    b.act('defend')
    b.act('disrupt')
    expect(b.intent).toBe('heavy')
  })

  it('體力過半時變招、當回合停手，之後從新招式的第一招開始', () => {
    const b = start()
    b.enemy.hp = boss.stats.hp / 2 + 1
    const hp = b.hero.hp
    const events = b.act('attack')
    expect(events.map((e) => e.kind)).toEqual(['hit', 'phase'])
    expect([b.phase, b.intent, b.hero.hp]).toEqual([1, 'charge', hp])
    // 停手只有一回合
    expect(b.act('defend').map((e) => e.kind)).toEqual(['guard', 'charge'])
    expect(b.intent).toBe('heavy')
  })

  it('架盾時被打進下一階段，不會漏掉或多跳一招', () => {
    const b = start()
    b.intent = 'brace'
    b.enemy.hp = boss.stats.hp / 2 + 1
    b.act('attack')
    expect([b.phase, b.intent]).toEqual([1, 'charge'])
  })

  it('致命一擊直接獲勝，不會先變招', () => {
    const b = start()
    b.enemy.hp = 1
    expect(b.act('attack').map((e) => e.kind)).toEqual(['hit', 'end'])
  })
})

describe('平衡：第一章頭目', () => {
  function winRate(policy: (b: Battle, rng: () => number) => Command, level: number, gear: string[] = []) {
    const runs = 400
    let wins = 0
    for (let seed = 0; seed < runs; seed++) {
      const p = new Progress(hero)
      p.level = level
      for (const id of gear) { p.inventory.add(id); p.toggleGear(id) }
      p.rest()
      const b = new Battle(hero, boss, createRng(seed), { stats: p.stats, hp: p.hp, skills: p.skills })
      const rng = createRng(seed + 9999)
      for (let i = 0; !b.result && i < 200; i++) b.act(policy(b, rng))
      if (b.result === 'win') wins++
    }
    return wins / runs
  }
  const usual = ['spring-straw-hat', 'spring-silk-knot']
  const all = [...usual, 'spring-thorn-whip', 'spring-moss-mail']
  /** 看得懂但五次會失誤一次的玩家。 */
  const human = (b: Battle, rng: () => number) => (rng() < 0.2 ? 'attack' : readTheEnemy(b))

  it('打過前面的敵人（2 級）且看懂預告就能贏，偶爾失誤則有輸有贏', () => {
    expect(winRate(readTheEnemy, 2)).toBeGreaterThan(0.95)
    const rate = winRate(human, 2, usual)
    expect(rate).toBeGreaterThan(0.4)
    expect(rate).toBeLessThan(0.95)
  })

  it('就算全裝備，只會一招也過不了', () => {
    expect(winRate(() => 'attack', 3, all)).toBeLessThan(0.05)
    expect(winRate((b) => (b.intent === 'heavy' ? 'defend' : 'attack'), 3, all)).toBeLessThan(0.15)
  })
})

it('頭目設定完整', () => {
  for (const c of Object.values(CHARACTERS)) {
    if (!c.phases) continue
    expect(c.phases[0].from).toBe(1)
    c.phases.forEach((p, i) => {
      if (i) expect(p.from).toBeLessThan(c.phases![i - 1].from)
      if (i) expect(p.line, c.id).toBeTruthy()
      p.pattern.forEach((x, k) => { if (x === 'charge') expect(p.pattern[(k + 1) % p.pattern.length]).toBe('heavy') })
      expect(p.pattern.every((x) => x === 'heavy' || x === 'charge')).toBe(false)
    })
  }
  for (const ch of CHAPTERS) {
    if (!ch.boss) continue
    const placed = ch.enemies.find((e) => e.id === ch.boss)
    expect(CHARACTERS[placed!.character].phases, ch.id).toBeDefined()
    // 打贏才有出口，所以失敗後的復活點不能就在頭目的觸發範圍內
    expect(placed!.reach ?? 1.05).toBeLessThan(2)
  }
})

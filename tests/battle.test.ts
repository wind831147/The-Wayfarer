import { describe, expect, it } from 'vitest'
import { CHARACTERS } from '../src/content/characters.ts'
import { CHAPTERS } from '../src/content/story.ts'
import { createRng } from '../src/core/random.ts'
import { BattleScene } from '../src/game/battle-scene.ts'
import { Battle, effectiveStats, readTheEnemy, type Command } from '../src/game/battle.ts'
import { buildChapterMap, enemyTouched } from '../src/game/chapter-map.ts'
import { Walker } from '../src/game/walker.ts'
import { reachable } from '../src/world/pathfinding.ts'

const { hero } = CHARACTERS
const enemies = Object.values(CHARACTERS).filter((c) => c.role === 'enemy')

function simulate(enemy: (typeof enemies)[number], policy: (b: Battle) => Command, runs = 500) {
  let wins = 0
  let turns = 0
  let left = 0
  for (let seed = 0; seed < runs; seed++) {
    const b = new Battle(hero, enemy, createRng(seed))
    while (!b.result) {
      b.act(policy(b))
      if (++turns > runs * 100) throw new Error('戰鬥打不完')
    }
    if (b.result === 'win') { wins++; left += b.hero.hp / b.hero.stats.hp }
  }
  return { winRate: wins / runs, turns: turns / runs, hpLeft: left / Math.max(1, wins) }
}

describe('戰鬥規則', () => {
  const fixed = () => 0.5

  it('裝備會加進能力值', () => {
    expect(effectiveStats(hero).atk).toBe(13)
  })

  it('防住重擊會看破，下一擊加倍後消耗掉', () => {
    const b = new Battle(hero, enemies[0], fixed)
    b.intent = 'heavy'
    expect(b.act('defend').map((e) => e.kind)).toEqual(['guard', 'hit', 'insight'])
    const strong = b.act('attack')[0]
    const normal = b.act('attack')[0]
    expect(strong.kind === 'hit' && normal.kind === 'hit' && strong.damage > normal.damage * 2).toBe(true)
    expect(b.insight).toBe(false)
  })

  it('防普通攻擊只會減傷，不會看破', () => {
    const b = new Battle(hero, enemies[0], fixed)
    b.act('defend')
    expect(b.insight).toBe(false)
  })

  it('蓄力之後一定是重擊，且分出勝負後不再行動', () => {
    const b = new Battle(hero, enemies[0], fixed)
    b.intent = 'charge'
    b.act('defend')
    expect(b.intent).toBe('heavy')
    b.hero.hp = 1
    expect(b.act('attack').at(-1)).toEqual({ kind: 'end', result: 'lose' })
    expect(b.act('attack')).toEqual([])
  })
})

describe.each(enemies.map((e) => ({ e, name: e.name })))('平衡：$name', ({ e }) => {
  it('看懂預告穩贏但不輕鬆，無腦攻擊很難贏，戰鬥不拖', () => {
    const smart = simulate(e, readTheEnemy)
    const spam = simulate(e, () => 'attack')
    expect(smart.winRate).toBeGreaterThan(0.95)
    expect(smart.hpLeft).toBeLessThan(0.7)
    expect(spam.winRate).toBeLessThan(0.35)
    expect(smart.turns).toBeLessThan(11)
  })
})

it('演出時間軸最後的血量與規則一致，並會自己播完', () => {
  const scene = new BattleScene(new Battle(hero, enemies[0], createRng(3)))
  let popups = 0
  scene.onPopup = () => popups++
  for (let i = 0; i < 60 * 120 && !scene.finished; i++) scene.update(1 / 60, true)
  expect(scene.finished).toBe(true)
  expect(scene.shown).toEqual({ hero: scene.battle.hero.hp, enemy: scene.battle.enemy.hp })
  expect(popups).toBeGreaterThan(3)
})

describe.each(CHAPTERS.filter((c) => c.enemies.length).map((ch) => ({ ch, id: ch.id })))('敵人配置 $id', ({ ch }) => {
  const map = buildChapterMap(ch)

  it('敵人存在、走得到、不貼著起點', () => {
    const seen = reachable(map, map.recipe.spawn)
    expect(new Set(ch.enemies.map((e) => e.id)).size).toBe(ch.enemies.length)
    for (const e of ch.enemies) {
      expect(CHARACTERS[e.character]?.role, e.id).toBe('enemy')
      expect(seen.has(map.idx(...e.at)), e.id).toBe(true)
      expect(Math.hypot(e.at[0] - map.recipe.spawn[0], e.at[1] - map.recipe.spawn[1])).toBeGreaterThan(6)
    }
  })

  it('走到隔壁格就會觸發戰鬥，離兩格則不會', () => {
    const [x, z] = ch.enemies[0].at
    expect(enemyTouched(new Walker(map, [x - 1, z]), ch.enemies)).toBe(ch.enemies[0])
    expect(enemyTouched(new Walker(map, [x - 2, z]), ch.enemies)).toBeNull()
  })

  it('戰鬥舞台平坦且沒有障礙', () => {
    const cells = map.arenaCells()
    expect(cells.length).toBe(27)
    const heights = new Set(cells.map(([x, z]) => (map.walkable(x, z) ? map.height[map.idx(x, z)] : NaN)))
    expect(heights.size).toBe(1)
    expect(heights.has(NaN)).toBe(false)
  })
})

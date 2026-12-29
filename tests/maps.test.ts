import { describe, expect, it } from 'vitest'
import { CHARACTERS } from '../src/content/characters.ts'
import { MAPS } from '../src/content/maps/index.ts'
import { CHAPTERS } from '../src/content/story.ts'
import { buildChapterMap } from '../src/game/chapter-map.ts'
import { FIXED_DT } from '../src/core/loop.ts'
import { Tour } from '../src/game/tour.ts'
import { Walker } from '../src/game/walker.ts'
import { DIRS, GameMap } from '../src/world/game-map.ts'
import { findPath, reachable } from '../src/world/pathfinding.ts'
import type { Dir, MapRecipe } from '../src/world/types.ts'

describe.each(Object.entries(MAPS))('地圖 %s', (id, recipe) => {
  // 有章節使用的地圖要連同 NPC 一起驗證，避免 NPC 堵住路
  const chapter = CHAPTERS.find((c) => c.mapId === id)
  const map = chapter ? buildChapterMap(chapter) : new GameMap(recipe)

  it('配方沒有錯誤', () => {
    expect(recipe.id).toBe(id)
    expect(map.issues).toEqual([])
  })

  it('每一格樓梯的上下兩端都接得上', () => {
    const opposite: Record<Dir, Dir> = { n: 's', s: 'n', e: 'w', w: 'e' }
    const broken: string[] = []
    map.stairsUp.forEach((up, i) => {
      if (!up) return
      const x = i % map.w
      const z = Math.floor(i / map.w)
      if (!map.canStep(x, z, up) || !map.canStep(x, z, opposite[up])) broken.push(`(${x},${z})`)
    })
    expect(broken).toEqual([])
  })

  it('景點與出口都能從起點抵達，且沒有大片走不到的區域', () => {
    const seen = reachable(map, recipe.spawn)
    for (const at of [...recipe.waypoints.map((w) => w.at), recipe.exit]) expect(seen.has(map.idx(...at)), `${at}`).toBe(true)
    let walkable = 0
    for (let z = 0; z < map.d; z++) for (let x = 0; x < map.w; x++) if (map.walkable(x, z)) walkable++
    expect(seen.size / walkable).toBeGreaterThan(0.75)
  })

  it('色塊能實際走完所有景點並抵達出口，途中不穿模', () => {
    const tour = new Tour(map)
    const walker = new Walker(map, recipe.spawn)
    const names: string[] = []
    const clipped: string[] = []
    let ticks = 0
    while (!(names.length === tour.total && tour.atExit(walker.x, walker.z)) && ticks < 60 * 240) {
      if (!walker.following) expect(walker.goTo(tour.target)).toBe(true)
      walker.update(FIXED_DT, null, CHARACTERS.hero.move.walk)
      if (!walker.fits(walker.x, walker.z)) clipped.push(`${walker.x.toFixed(2)},${walker.z.toFixed(2)}`)
      const w = tour.visit(walker.x, walker.z)
      if (w) names.push(w.name)
      ticks++
    }
    expect(clipped).toEqual([])
    expect(names.length).toBe(tour.total)
    expect(tour.atExit(walker.x, walker.z)).toBe(true)
  })

  it('手動亂走時永遠不會進入非法位置，高度也不會跳階', () => {
    const walker = new Walker(map, recipe.spawn)
    const dirs = Object.values(DIRS)
    for (let i = 0; i < 20000; i++) {
      const [x, z] = dirs[Math.floor(i / 45) * 7 % 11 % 4]
      const before = map.heightAt(walker.x, walker.z)
      walker.update(FIXED_DT, { x, z }, CHARACTERS.hero.move.run)
      expect(walker.fits(walker.x, walker.z)).toBe(true)
      expect(Math.abs(map.heightAt(walker.x, walker.z) - before)).toBeLessThan(0.3)
    }
  })
})

describe('移動規則', () => {
  const recipe: MapRecipe = {
    id: 't', name: 't', season: 'spring', size: [7, 7], seed: 1, base: 'grass', spawn: [3, 6], exit: [3, 0], waypoints: [],
    ops: [
      { op: 'rect', at: [0, 0], size: [7, 3], h: 1 },
      { op: 'stairs', at: [3, 3], size: [1, 1], h: 0.5 },
    ],
  }
  const map = new GameMap(recipe)

  it('懸崖不能直接爬，只能走樓梯，且不能從樓梯側面進出', () => {
    expect(map.canStep(1, 3, 'n')).toBe(false)
    expect(map.canStep(3, 4, 'n')).toBe(true)
    expect(map.canStep(3, 3, 'n')).toBe(true)
    expect(map.canStep(2, 3, 'e')).toBe(false)
    expect(findPath(map, [0, 6], [0, 0])).toContainEqual([3, 3])
  })

  it('樓梯高度連續', () => {
    expect(map.heightAt(3.5, 3.999)).toBeCloseTo(0, 2)
    expect(map.heightAt(3.5, 3.001)).toBeCloseTo(1, 2)
  })
})

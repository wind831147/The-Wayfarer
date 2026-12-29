// 在終端機以 ASCII 預覽地圖：npm run map:preview -- spring
import { MAPS } from '../src/content/maps/index.ts'
import { CHAPTERS } from '../src/content/story.ts'
import { buildChapterMap } from '../src/game/chapter-map.ts'
import { GameMap } from '../src/world/game-map.ts'
import { PROP_DEFS } from '../src/world/props.ts'
import type { TerrainId } from '../src/world/types.ts'

const GLYPH: Record<TerrainId, string> = {
  grass: '.', path: ':', soil: ';', sand: ',', stone: '=', water: '~', ice: '-', bridge: '#', stairs: '^',
}

const ids = process.argv.slice(2)
for (const id of ids.length ? ids : Object.keys(MAPS)) {
  if (!MAPS[id]) {
    console.error(`找不到地圖 ${id}，可用：${Object.keys(MAPS).join(', ')}`)
    process.exit(1)
  }
  const chapter = CHAPTERS.find((c) => c.mapId === id)
  const map = chapter ? buildChapterMap(chapter) : new GameMap(MAPS[id])
  const marks = new Map<number, string>()
  for (const p of map.props) {
    for (const [dx, dz] of PROP_DEFS[p.kind].solid) {
      if (map.inside(p.x + dx, p.z + dz)) marks.set(map.idx(p.x + dx, p.z + dz), p.kind[0].toUpperCase())
    }
  }
  for (const npc of chapter?.npcs ?? []) marks.set(map.idx(...npc.at), '&')
  for (const enemy of chapter?.enemies ?? []) marks.set(map.idx(...enemy.at), '!')
  map.recipe.waypoints.forEach((w, i) => marks.set(map.idx(...w.at), String(i + 1)))
  marks.set(map.idx(...map.recipe.spawn), '@')
  marks.set(map.idx(...map.recipe.exit), '>')
  console.log(`\n${id}「${map.recipe.name}」 ${map.w}x${map.d}`)
  for (let z = 0; z < map.d; z++) {
    let ground = ''
    let heights = ''
    for (let x = 0; x < map.w; x++) {
      const i = map.idx(x, z)
      ground += marks.get(i) ?? GLYPH[map.terrain[i]]
      heights += map.stairsUp[i] ? '/' : String(map.height[i])
    }
    console.log(`${String(z).padStart(2)} ${ground}  ${heights}`)
  }
  for (const issue of map.issues) console.log(`  ⚠ ${issue}`)
}

import type { CharacterDef } from '../../src/characters/types.ts'
import type { ActDef } from '../../src/content/acts/types.ts'
import type { MapRecipe } from '../../src/content/maps/types.ts'
import type { ChapterDef } from '../../src/content/story/types.ts'
import { EQUIPMENT, ITEMS } from '../../src/items/index.ts'
import { SKILLS } from '../../src/skills/index.ts'

/**
 * 測試專用的小世界：三章、兩張平地，前兩章是景點與敵人，第三章照關卡走。測流程與進度時用它取代正式內容，
 * 這樣加敵人、改劇情、換地圖都不會影響那些測試。
 * 用法：在測試檔最上面 vi.mock 三個資料檔，照 session.test.ts。
 */

/** 只是需要「某個道具、裝備、招式」，是哪一個都可以。 */
export const [ITEM] = Object.keys(ITEMS)
export const [GEAR] = Object.keys(EQUIPMENT)
export const [SKILL] = Object.keys(SKILLS)

const field: MapRecipe = {
  id: 'field', name: '試驗場', season: 'spring', size: [24, 12], seed: 1, base: 'grass',
  spawn: [2, 6], exit: [21, 6], arena: [12, 9],
  waypoints: [{ name: '樹下', at: [6, 6] }, { name: '井邊', at: [12, 2] }],
  ops: [{ op: 'prop', kind: 'rock', at: [2, 10] }],
}
const hall: MapRecipe = {
  id: 'hall', name: '後院', season: 'spring', size: [12, 12], seed: 2, base: 'grass',
  spawn: [2, 6], exit: [9, 6], waypoints: [{ name: '台階', at: [5, 6] }], ops: [],
}
export const MAPS: Record<string, MapRecipe> = { field, hall }

const person = (id: string, patch: Partial<CharacterDef>): CharacterDef => ({
  id, name: id, role: 'npc', silhouette: '', appearance: { kind: 'block', color: '#888888', size: [0.6, 1] },
  move: { walk: 2, run: 3 }, stats: { hp: 1, atk: 0, def: 0, spd: 1 }, equipment: {}, ...patch,
})
export const CHARACTERS: Record<string, CharacterDef> = {
  hero: person('hero', { role: 'player', stats: { hp: 100, atk: 10, def: 8, spd: 10 }, skills: [{ id: SKILL, level: 2 }] }),
  friend: person('friend', {}),
  grunt: person('grunt', { role: 'enemy', stats: { hp: 10, atk: 5, def: 0, spd: 1 }, exp: 5, drops: [{ id: ITEM, chance: 1 }, { id: GEAR, chance: 1 }] }),
  rival: person('rival', { role: 'enemy', stats: { hp: 30, atk: 5, def: 0, spd: 1 }, phases: [{ from: 1, pattern: ['strike'] }], bout: { openPower: 2, won: '贏了。', lost: '輸了。', tells: { strike: '動了' }, results: { strike: { attack: '撞上', defend: '擋住' } }, shouts: { open: '來！' } } }),
  chief: person('chief', { role: 'enemy', stats: { hp: 30, atk: 10, def: 0, spd: 1 }, exp: 5 }),
}

/** 分成三關的一章：前兩關緊接著、同一張圖，第三關換圖。 */
const ACTS: ActDef[] = [
  { id: 'dawn', title: '清早', map: 'field', tone: 'qing', hero: { who: 'hero', at: [2, 6] }, cast: [{ who: 'friend', at: [4, 2] }],
    steps: [
      { do: 'goal', text: '走到樹下' },
      { do: 'reach', zone: [[6, 5], [1, 3]] },
      { do: 'say', passage: { id: 'under-tree', lines: [{ speaker: 'friend', text: '來了。' }] } },
      { do: 'flag', set: { met: '是' } },
    ] },
  { id: 'noon', title: '中午', map: 'field', tone: 'qing', seamless: true, hero: { who: 'hero', at: [6, 6] }, cast: [{ who: 'friend', at: [4, 2] }],
    steps: [
      { do: 'goal', text: '去井邊' },
      { do: 'reach', zone: [[11, 1], [2, 3]] },
      { do: 'say', passage: { id: 'at-well', lines: [{ speaker: 'friend', text: '見過了。', when: { met: '是' } }, { speaker: 'friend', text: '沒見過。', when: { met: '否' } }] } },
    ] },
  { id: 'night', title: '晚上', map: 'hall', tone: 'night', hero: { who: 'hero', at: [2, 6] }, cast: [{ who: 'rival', at: [8, 9] }],
    steps: [
      { do: 'goal', text: '' }, { do: 'reach', zone: [[4, 5], [1, 3]] }, { do: 'picture', picture: { id: 'sheet', title: '', image: '', must: [0, 1], panels: ['一', '二'].map((text) => ({ name: text, text, area: [0, 0, 1, 1] })) } },
      { do: 'gain', keepsake: 'chart' }, { do: 'reach', zone: [[7, 6], [1, 1]] },
      { do: 'duel', foe: 'rival', won: { result: '贏' }, lost: { result: '輸' } }, { do: 'reach', zone: [[9, 6], [1, 1]] },
    ] },
]

export const CHAPTERS: ChapterDef[] = [
  { id: 't1', number: 1, title: '一', subtitle: '', mapId: 'field', mood: '',
    npcs: [{ character: 'friend', at: [4, 2] }],
    boss: 'gate',
    enemies: [
      { id: 'north', character: 'grunt', at: [16, 2] },
      { id: 'gate', character: 'chief', at: [20, 6] },
      { id: 'south', character: 'grunt', at: [16, 10] },
    ],
    beats: [
      { id: 'arrive', trigger: { on: 'enter' }, lines: [{ speaker: null, text: '到了。' }, { speaker: 'hero', text: '走吧。' }] },
      { id: 'hello', trigger: { on: 'talk', npc: 'friend' }, lines: [{ speaker: 'friend', text: '你好。' }] },
      { id: 'well', trigger: { on: 'waypoint', name: '井邊' }, lines: [{ speaker: null, text: '有一口井。' }] },
      { id: 'stop', trigger: { on: 'battle', enemy: 'gate' }, lines: [{ speaker: 'chief', text: '站住。' }] },
      { id: 'yield', trigger: { on: 'win', enemy: 'gate' }, lines: [{ speaker: 'chief', text: '過去吧。' }] },
      { id: 'leave', trigger: { on: 'exit' }, lines: [{ speaker: 'hero', text: '再見。' }] },
    ],
  },
  { id: 't2', number: 2, title: '二', subtitle: '', mapId: 'hall', mood: '', npcs: [], enemies: [], beats: [] },
  { id: 't3', number: 3, title: '三', subtitle: '', mapId: 'field', mood: '', npcs: [], enemies: [], beats: [], acts: ACTS },
]

/** 第一章裡某個敵人的配置。 */
export const foe = (id: string) => CHAPTERS[0].enemies.find((e) => e.id === id)!

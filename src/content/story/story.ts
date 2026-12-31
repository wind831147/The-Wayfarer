import { CHILDHOOD } from './wuling/childhood.ts'
import { MORNING } from './wuling/morning.ts'
import { NOON } from './wuling/noon.ts'
import { NIGHT } from './wuling/night.ts'
import { OLD_HOUSE } from './wuling/old-house.ts'
import { RECKONING } from './wuling/reckoning.ts'
import { GROWING } from './wuling/growing.ts'
import type { ChapterDef } from './types.ts'

/** 陣列順序即遊玩順序。霧嶺村是正式的第一章；四季是早期用來驗證系統的暫定章節。 */
export const CHAPTERS: ChapterDef[] = [
  { id: 'wuling', number: 1, title: '第一章', subtitle: '霧嶺村', mapId: 'wuling-town', mood: '靜、好奇、好玩，最後一口氣涼一下',
    npcs: [], enemies: [], beats: [], acts: [...CHILDHOOD, ...GROWING, ...MORNING, ...NOON, ...OLD_HOUSE, ...RECKONING, ...NIGHT], ending: '第一章　霧嶺村',
  },
  { id: 'ch1', draft: true, number: 1, title: '春', subtitle: '櫻霞之里', mapId: 'spring', mood: '啟程、相遇、好奇',
    npcs: [
      { character: 'elder', at: [12, 16] },
      { character: 'flower-child', at: [24, 20] },
      { character: 'peddler', at: [34, 16] },
    ],
    boss: 'guardian',
    enemies: [
      { id: 'stairs', character: 'thornling', at: [37, 8] },
      { id: 'road', character: 'mossback', at: [37, 19] },
      { id: 'guardian', character: 'bloom-armor', at: [44, 20], reach: 1.7 },
      { id: 'meadow', character: 'thornling', at: [29, 24] },
    ],
    beats: [
      { id: 'ch1-enter', trigger: { on: 'enter' }, lines: [
        { speaker: null, text: '風裡有櫻花的味道。' },
        { speaker: 'hero', text: '前面好像有個村子。' },
      ] },
      { id: 'ch1-elder', trigger: { on: 'talk', npc: 'elder' }, lines: [
        { speaker: 'elder', text: '外地人？難得難得。' },
        { speaker: 'elder', text: '過了橋往北走，山丘上有棵千年櫻。' },
        { speaker: 'elder', text: '看完了，回來跟我說說它開得如何。' },
      ] },
      { id: 'ch1-elder-after', trigger: { on: 'talk', npc: 'elder' }, requires: ['ch1-elder', 'ch1-sakura'], lines: [
        { speaker: 'hero', text: '花開得很好，整座山丘都是粉紅色的。' },
        { speaker: 'elder', text: '那就好。我這雙腿，已經爬不上去了。' },
        { speaker: 'elder', text: '謝謝你替我看了一眼。' },
      ] },
      { id: 'ch1-child', trigger: { on: 'talk', npc: 'flower-child' }, lines: [
        { speaker: 'flower-child', text: '噓！我在數花瓣。' },
        { speaker: 'flower-child', text: '……啊，數到哪裡了？都是你啦！' },
      ] },
      { id: 'ch1-child-again', trigger: { on: 'talk', npc: 'flower-child' }, requires: ['ch1-child'], lines: [
        { speaker: 'flower-child', text: '一、二、三……不要跟我說話！' },
      ] },
      { id: 'ch1-peddler', trigger: { on: 'talk', npc: 'peddler' }, lines: [
        { speaker: 'peddler', text: '客人，我的貨還卡在半路上呢。' },
        { speaker: 'peddler', text: '東邊那道光柱？走進去就到海邊了。' },
      ] },
      { id: 'ch1-sakura', trigger: { on: 'waypoint', name: '千年櫻丘' }, lines: [
        { speaker: null, text: '花瓣落在肩上，沒有重量。' },
        { speaker: 'hero', text: '……原來真的有這麼大的樹。' },
      ] },
      { id: 'ch1-boss', trigger: { on: 'battle', enemy: 'guardian' }, lines: [
        { speaker: null, text: '光柱前，一副空鎧甲慢慢站了起來。' },
        { speaker: 'hero', text: '你也在等誰回來嗎？' },
        { speaker: null, text: '鎧甲沒有回答，只是舉起了手。' },
      ] },
      { id: 'ch1-boss-win', trigger: { on: 'win', enemy: 'guardian' }, lines: [
        { speaker: null, text: '根鬚鬆開，鎧甲散成一地花瓣。' },
        { speaker: 'hero', text: '……辛苦你了。休息吧。' },
      ] },
      { id: 'ch1-exit', trigger: { on: 'exit' }, lines: [
        { speaker: 'hero', text: '聞到海的味道了。走吧。' },
      ] },
    ],
  },
  { id: 'ch2', draft: true, number: 2, title: '夏', subtitle: '蒼浪海岸', mapId: 'summer', mood: '熱情、冒險、羈絆', npcs: [], enemies: [], beats: [] },
  { id: 'ch3', draft: true, number: 3, title: '秋', subtitle: '楓金梯田', mapId: 'autumn', mood: '收穫、離別、真相', npcs: [], enemies: [], beats: [] },
  { id: 'ch4', draft: true, number: 4, title: '冬', subtitle: '白夜雪峰', mapId: 'winter', mood: '孤獨、抉擇、希望', npcs: [], enemies: [], beats: [] },
]

import type { ChapterDef } from './types.ts'

/** 暫定四章，以季節為骨架；beats 等劇情定案後再填。陣列順序即遊玩順序。 */
export const CHAPTERS: ChapterDef[] = [
  { id: 'ch1', number: 1, title: '春', subtitle: '櫻霞之里', mapId: 'spring', mood: '啟程、相遇、好奇', beats: [] },
  { id: 'ch2', number: 2, title: '夏', subtitle: '蒼浪海岸', mapId: 'summer', mood: '熱情、冒險、羈絆', beats: [] },
  { id: 'ch3', number: 3, title: '秋', subtitle: '楓金梯田', mapId: 'autumn', mood: '收穫、離別、真相', beats: [] },
  { id: 'ch4', number: 4, title: '冬', subtitle: '白夜雪峰', mapId: 'winter', mood: '孤獨、抉擇、希望', beats: [] },
]

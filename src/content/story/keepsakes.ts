import type { PictureDef } from '../acts/index.ts'

/** 小人圖是三乘三的格子，畫框從 26 像素開始，一格 129.5，整張 440。 */
const cell = (i: number): [number, number, number, number] => [(26 + (i % 3) * 129.5) / 440, (26 + Math.floor(i / 3) * 129.5) / 440, 129 / 440, 129 / 440]

/** 小人圖：八格加落款。對白照規格 1-2 逐字。 */
const chart: PictureDef = {
  id: 'chart', title: '小人圖', image: 'figures', must: [0, 2, 3],
  panels: [
    { name: '第一格', text: '兩腳站穩。' },
    { name: '第二格', text: '退半步。' },
    { name: '第三格', text: '手臂護在身前。' },
    { name: '第四格', text: '踏前一步。' },
    { name: '第五格', text: '側頭看人。' },
    { name: '第六格', text: '搶先出手。' },
    { name: '第七格', text: '攤開右手，接住一把劍。' },
    { name: '第八格', text: '沒有人。只有字：站穩了再出手。' },
    { name: '落款', text: '知、名、不、具。……姓知，名字好長。' },
  ].map((p, i) => ({ ...p, area: cell(i) })),
}

/** 留在身上的東西。拿到後記在旗標裡，有 picture 的可以從選單重看。icon 是 public/props/icons/ 裡的圖。 */
export const KEEPSAKES: Record<string, { name: string; icon: string; picture?: PictureDef }> = {
  chart: { name: '小人圖', icon: 'figures', picture: chart },
  whistle: { name: '竹哨', icon: 'whistle' },
}

import type { PictureDef, Sheet } from '../acts/index.ts'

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

/** 信紙一頁：字的位置照 paper.json。 */
const page = (i: number, text: string, more: Partial<Sheet> = {}): Sheet => ({ image: `letter-${i}`, size: [400, 380], ink: [{ text, rect: [54, 44, 296, 296], size: 23, line: 2.1 }], ...more })
/** 小人圖的落款，剪下來放在信的落款旁邊比。 */
const sign: Sheet['match'] = { image: 'figures', from: [356 / 440, 292 / 440, 34 / 440, 119 / 440], at: [22, 212, 34, 119] }

/** 甕裡的信，五頁。原文照規格 1-5 逐字。 */
export const letter: PictureDef = {
  id: 'letter', title: '信', image: 'letter-1', must: [0, 1, 2, 3, 4],
  panels: [
    page(1, '九月初'),
    page(2, '霧嶺到了。妳抄的路單很清楚，一步也沒走錯。'),
    page(3, '這家人好客，一家十一口輪流替我添茶。主人帶我去看後山的竹子，說竹子響過三聲，風才到。我聽了一晚，學到不少。'),
    page(4, '夜深了，他們都歇下，我不好再驚動。走時我把茶盞一只只扣好，沒讓他們送。'),
    page(5, '山裡潮，信折緊些才不會散。明日去驛上看馬。', { match: sign }),
  ].map((sheet, i) => ({ name: `第${'一二三四五'[i]}頁`, text: i ? '' : '（後面那個字被潮氣糊掉了。）', sheet, next: '翻頁' })),
}

/** 信的落款和圖上的落款並排。 */
export const signature: PictureDef = { ...letter, id: 'letter-sign', must: [0], panels: [{ ...letter.panels[4], text: '知、名、不、具。　一筆一劃，都一樣。' }] }
/** 信的第二頁，停在路單那一行。 */
export const opening: PictureDef = { ...letter, id: 'letter-opening', must: [0], panels: [letter.panels[1]] }

/** 留在身上的東西。拿到後記在旗標裡，有 picture 的可以從選單重看。icon 是 public/props/icons/ 裡的圖。 */
export const KEEPSAKES: Record<string, { name: string; icon: string; picture?: PictureDef }> = {
  chart: { name: '小人圖', icon: 'figures', picture: chart },
  whistle: { name: '竹哨', icon: 'whistle' },
  basket: { name: '竹籃', icon: 'basket' },
  letter: { name: '第一封信', icon: 'letter', picture: letter },
  bead: { name: '算盤珠', icon: 'bead' },
  half: { name: '斷竹竿', icon: 'pole-broken' },
  shoes: { name: '新鞋', icon: 'shoes' },
  umbrella: { name: '傘', icon: 'umbrella' },
  soil: { name: '芋葉包的土', icon: 'soil' },
}

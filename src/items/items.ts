export interface ItemDef {
  id: string
  name: string
  description: string
  /** heal：回復固定體力，隨處可用；qi：增加氣，只能在戰鬥中使用。 */
  effect: { kind: 'heal'; amount: number } | { kind: 'qi'; amount: number }
  /** 圖示主色。 */
  tint: string
}

export const ITEMS: Record<string, ItemDef> = {
  'spring-nectar': { id: 'spring-nectar', name: '花蜜', description: '回復 50 點體力', effect: { kind: 'heal', amount: 50 }, tint: '#f2b13c' },
  'spring-tea': { id: 'spring-tea', name: '春茶', description: '戰鬥中增加 3 點氣', effect: { kind: 'qi', amount: 3 }, tint: '#7fb84e' },
}

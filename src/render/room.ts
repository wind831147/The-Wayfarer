/** 上面有面板時，頭與面板之間留幾個像素：放得下頭上喊的一句。 */
const SHOUT = 52

/**
 * 面板只讓出畫面的第 top 到 bottom 個像素，畫面要往上挪幾成高（負的是往下），每個人才會整個露在裡面。
 * 人的腳與頭是挪之前在畫面的幾成高。放不下時先顧頭。
 */
export function makeRoom(room: { top: number; bottom: number }, height: number, people: { feet: number; head: number }[]): number {
  let raised = 0
  for (const { feet } of people) raised = Math.max(raised, feet - room.bottom / height + 0.025)
  // 只有下方有面板時，沒有理由往下挪
  const [above, least] = room.top ? [(room.top + SHOUT) / height, -1] : [0.07, 0]
  for (const { head } of people) raised = Math.max(least, Math.min(raised, head - above))
  return raised
}

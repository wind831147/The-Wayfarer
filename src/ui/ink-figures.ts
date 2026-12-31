/** 小人圖的每一格：毛筆勾的小人。畫布是 100 × 120，腳踩在 y 106。 */
const stroke = (d: string, w: number, extra = '') => `<path d="${d}" stroke-width="${w}" ${extra}/>`
const head = (x: number, y: number, r = 7.5) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`
/** 直排的字。 */
const column = (text: string, x: number, y: number, size: number) =>
  `<g stroke="none" fill="currentColor" font-size="${size}" text-anchor="middle">${[...text].map((c, i) => `<text x="${x}" y="${y + i * size * 1.12}">${c}</text>`).join('')}</g>`
/** 地面淡淡一筆。 */
const ground = stroke('M12 108 Q50 105 88 108', 2, 'opacity=".35"')

const FIGURES = [
  // 兩腳站穩
  ground + head(50, 26) + stroke('M50 35 L50 70', 7) + stroke('M50 70 L36 105 M50 70 L64 105', 6) + stroke('M50 42 L37 56 L38 68 M50 42 L64 54 L70 50', 5) + stroke('M71 14 L70 106', 3.4),
  // 退半步
  ground + head(43, 28) + stroke('M43 37 L41 70', 7) + stroke('M41 70 L25 86 L20 105 M41 70 L60 88 L68 105', 6) + stroke('M43 44 L58 54 M43 44 L52 62', 5) + stroke('M34 78 L84 34', 3.4) + stroke('M52 113 L32 113 M38 109 L32 113 L38 117', 2, 'opacity=".55"'),
  // 手臂護在身前
  ground + head(44, 27) + stroke('M44 36 L43 70', 7) + stroke('M43 70 L31 88 L30 105 M43 70 L58 87 L60 105', 6) + stroke('M44 43 L58 36 L68 44 M44 46 L56 58 L69 54', 5.5) + stroke('M71 12 L68 88', 4),
  // 踏前一步
  ground + head(50, 32) + stroke('M49 41 L42 72', 7) + stroke('M42 72 L26 90 L12 105 M42 72 L62 82 L64 105', 6) + stroke('M49 48 L66 52 M48 50 L58 60', 5) + stroke('M30 62 L97 46', 3.8),
  // 側頭看人
  ground + head(50, 26) + stroke('M57 26 L62 27', 3) + stroke('M66 25 L92 22', 1.8, 'stroke-dasharray="4 4" opacity=".6"') + stroke('M50 35 L49 70', 7) + stroke('M49 70 L39 105 M49 70 L60 105', 6) + stroke('M50 42 L36 52 L42 64 M50 42 L62 56 L52 64', 5) + stroke('M26 78 L78 50', 3.4),
  // 搶先出手
  ground + head(56, 34) + stroke('M54 43 L42 74', 7.5) + stroke('M42 74 L24 88 L8 104 M42 74 L66 80 L72 105', 6.5) + stroke('M54 50 L74 42', 5.5) + stroke('M34 60 L98 24', 4.2) + stroke('M60 14 Q86 12 96 34', 2, 'opacity=".5"') + stroke('M54 20 Q84 16 90 44', 1.4, 'opacity=".4"'),
  // 攤開右手，接住一把劍
  ground + head(40, 28) + stroke('M40 37 L40 70', 7) + stroke('M40 70 L29 105 M40 70 L52 105', 6) + stroke('M40 44 L28 58 L30 70', 5) + stroke('M40 44 L58 56 L74 56', 5) + stroke('M74 56 L80 52', 3) + stroke('M60 48 L96 48', 3.4) + stroke('M70 43 L70 53', 3) + stroke('M78 18 L78 34 M86 22 L86 34', 1.6, 'opacity=".5"'),
  // 沒有人，只有字
  column('站穩了', 62, 34, 23) + column('再出手', 34, 34, 23),
  // 落款
  column('知名不具', 50, 30, 20) + '<g fill="#a8322a" stroke="none"><rect x="40" y="101" width="20" height="16"/></g>',
]

/** 第幾格的圖，從 0 算。 */
export const inkFigure = (i: number): string =>
  `<svg viewBox="0 0 100 120" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${FIGURES[i]}</svg>`

/** 指令旁畫的那一格。 */
export const COMMAND_FIGURE = { attack: 3, defend: 2 } as const

# content/maps：地圖

**負責**：地圖資料、依資料蓋出地形與高低、能不能走、找路、一個人怎麼移動。
**不負責**：誰站在哪、觸發什麼（`content/story`）、長什麼樣子（`render`）。

| 檔案 | 內容 |
|---|---|
| `types.ts` | `MapRecipe`（一張圖的配方）、`MapOp`（地形指令）、`PropKind`（四季的物件）、`Build`（城鎮的房屋、草木、擺設）、`Pt` |
| `recipes/<id>.ts` | 每張圖一檔，登記在 `recipes/index.ts` 的 `MAPS` |
| `props.ts` | `PROP_DEFS`：每種物件佔哪幾格、用立牌還是 3D 模型 |
| `game-map.ts` | `GameMap`：照配方蓋出來，`canStep`、`heightAt`、`issues` |
| `pathfinding.ts` | `findPath`、`reachable` |
| `walker.ts` | `Walker`：一個人的位置、碰撞、沿路線走 |

可以引用：`core`（亂數）。

## 座標

`x` 向東、`z` 向南（靠近鏡頭），`(0,0)` 是西北角。`Pt` 是**格子**；`Walker` 的 `x`、`z` 是連續值，格子中央在 `+0.5`。高度差只能走石階，石階的 `h` 是兩側的中間值。

## 常見工作

- **加地圖**：複製一份 `recipes/*.ts` → 登記 → 章節的 `mapId` 指過去 → `npm run map:preview -- <id>` 看平面圖 → `npm test`，每張圖都會自動驗證走得完。
- **加物件種類**：`types.ts` 的 `PropKind` → `props.ts` 填佔地 → `render/sprites.ts`（立牌）或 `render/structures.ts`（模型）畫出來，漏了這步要開地圖才會發現。
- **城鎮的房屋與擺設**：配方的 `builds`，`at` 是西北角、`size` 是佔幾格。`eaves`（簷）不佔格；`open` 是牆上的門洞。種類在 `BuildKind`，樣子在 [render](../../render/CLAUDE.md) 的 `town/`。佈局由 `map-design` skill 的 `assets/` 排好再搬過來。
- **調走路手感**：速度在角色的 `move`，身體半徑是 `walker.ts` 的 `RADIUS`。
- 怎麼排得好走、好看，以及灰模工具：`map-design` skill；資料寫法與除錯在 [data.md](../../../.claude/skills/map-design/references/data.md)。

## 不能破壞的規則

- 同一份配方每次都蓋出同樣的地圖：亂數一律用配方的 `seed`，不用 `Math.random`。
- `ops` 照順序執行，後面蓋過前面：高地 → 水 → 石階 → 路。路遇到水自動變橋。
- 蓋圖時發現的問題都進 `GameMap.issues`，測試要求是空的。
- 畫面靠 `prevX`、`prevZ` 內插。停住時呼叫 `hold()`，不要只是不更新，否則主角會來回抖動。
- 景點名稱寫在玩家存檔裡，公開後不要改。

## 測試

`tests/maps.test.ts`（每張圖走得完、樓梯接得上、不穿模）、`tests/battle.test.ts`（戰鬥舞台平坦）、`tests/dialogue.test.ts`（NPC 不被樹擋住）。

- 走路會自己讓路：被一格寬的東西擋住時往旁邊讓；離石階口 `STAIRS_NEAR` 格以內往石階按，會自己靠過去。

## 還沒做的

- **多個出口，各自指定通往哪張圖、從哪裡進場**（A2）：`MapRecipe.exit` 改成一份清單；判斷走到哪個在 `content/story` 的 `Tour`。
- **多個戰鬥舞台**：`arena` 改成清單，由敵人配置指定用哪個；`app/field.ts` 的 `battleSpot` 跟著改。

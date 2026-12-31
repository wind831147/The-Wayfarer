# 《不還客》

單人武俠劇情遊戲，HD-2D 風格的網頁遊戲：Three.js 畫場景，HTML／CSS 疊在上面當介面，沒有後端。

**現況**：程式還是早期的「四季」原型（春夏秋冬四張圖、色塊角色、暫定劇情）。故事、畫風、第一鎮規格已定案為武俠，還沒搬進程式。看到四季的內容，**規則照用，名字、造型、劇情不要沿用**。
進度與順序見 [docs/roadmap.md](docs/roadmap.md)，第一鎮要做的功能見 [09-systems.md](docs/story-drafts/ch1-production/09-systems.md)。

## 指令

| 指令 | 用途 |
|---|---|
| `npm run dev` | 開發版。`?map=spring` 跳過標題直接進圖，`&auto=1` 自動行走；帶 `?map=` 時不讀寫存檔 |
| `npm run check` | 型別檢查＋全部測試，約兩秒。**每次改完都跑** |
| `npx vitest run tests/flow.test.ts` | 只跑一個測試檔 |
| `npm run build` | 型別檢查＋輸出正式版到 `dist/` |
| `npm run map:preview -- spring` | 在終端機看地圖 |

開發版的主控台可以用 `game` 查看狀態，例如 `game.session.walker.cell`。

## 模組

每個模組的資料夾裡都有自己的 `CLAUDE.md`，**動手前先讀那一份**。

| 模組 | 負責 | 可以引用 |
|---|---|---|
| [core](src/core/CLAUDE.md) | 鍵盤、固定步長迴圈、亂數、設定、瀏覽器儲存 | 無 |
| [items](src/items/CLAUDE.md) | 裝備、道具、背包、掉落、能力值型別 `Stats` | 無 |
| [skills](src/skills/CLAUDE.md) | 招式資料 | 無 |
| [characters](src/characters/CLAUDE.md) | 角色資料、敵人預告型別 `Intent`、能力計算、成長 | items |
| [battle](src/battle/CLAUDE.md) | 戰鬥規則、平衡數值、自動打法、演出時間軸 | characters items skills |
| [content/maps](src/content/maps/CLAUDE.md) | 地圖資料、高低與碰撞、找路、走路 | core |
| [content/story](src/content/story/CLAUDE.md) | 章節、劇情段落、人物站位、觸發條件、景點進度 | content/maps |
| [content/dialogue](src/content/dialogue/CLAUDE.md) | 一段對話怎麼播 | content/story |
| [save](src/save/CLAUDE.md) | 存檔格式、檢查、轉版 | characters content/maps content/story core items |
| [render](src/render/CLAUDE.md) | 所有 3D 畫面：主題、立牌、建物、地形、鏡頭、後製 | characters content/maps core items |
| [ui](src/ui/CLAUDE.md) | 介面：對話框、戰鬥面板、背包、選單、標題 | battle characters content/dialogue content/story core items render save |
| [app](src/app/CLAUDE.md) | 把全部接起來：場面切換、輸入、何時存檔 | 全部 |

引用規則由 `tests/modules.test.ts` 自動檢查，允許表就是裡面的 `MAY_USE`：

- 跨模組只從對方的 `index.ts` 引用；同模組內直接引用檔案，不繞 `index.ts`。
- 規則與資料（battle、characters、content、items、save、skills）不碰 Three.js 與瀏覽器，才能在 Node 測試。`app` 裡也只有 `app/main.ts` 能碰瀏覽器。
- `app` 裡只有 `app/main.ts`、`app/field.ts` 真的載入 render 與 ui，`app/field.ts` 又只由 `app/main.ts` 載入；其餘用 `import type`。
- 場面（`app/modes/`）之間不互相引用。
- 沒有循環。需要反方向的資料時，用參數或回呼傳進去，不要改允許表。

## 要改什麼，去哪裡

| 要做的事 | 模組 |
|---|---|
| 加敵人、NPC、頭目 | characters 登記 → content/story 站位 |
| 加招式 | skills；新的效果種類再改 battle |
| 加裝備、道具 | items；掉落寫在 characters 的 `drops` |
| 加地圖、換站位 | content/maps、content/story；新物件的樣子在 render |
| 寫劇情與對白 | content/story |
| 調戰鬥難度 | battle 的 `BALANCE`、characters 的數值 |
| 加畫面、按鍵、流程 | app |
| 改介面排版 | ui 與根目錄的 `index.html` |

## 測試

- **測規則**：`tests/flow.test.ts`、`tests/session.test.ts` 用測試專用的小世界（`tests/support/tiny-world.ts`），不受正式內容影響。加流程規則的測試時照著用，不要寫死正式內容的名單、座標或步數。
- **測內容**：只改資料時會跑到的是 `tests/{content,maps,dialogue,battle,boss,inventory}.test.ts`（設定、走得到、平衡），以及 `tests/playthrough.test.ts`（第一章能從標題自動走完）。這些失敗，先檢查剛加的資料。

## 接下來的新功能放哪裡

都還沒做。編號是 [09-systems.md](docs/story-drafts/ch1-production/09-systems.md) 的編號，各模組說明的「還沒做的」有自己那一份。

| 功能 | 資料 | 規則 | 流程與畫面 |
|---|---|---|---|
| 一章多關、多張圖（A1、A2） | content/story 加「關」；content/maps 多個出口 | story 的 `Tour` 判斷走到哪個出口 | app 的 `Session` 記目前在哪一關，`ExploreMode` 換圖 |
| 旗標與條件（A16） | content/story 的 `requires` 擴充 | `StoryDirector.pick` | `Session` 持有，save 存 |
| 對話選項（B1） | content/story 的 `StoryBeat` | content/dialogue 記游標與選了什麼 | app 的 `DialogueMode`、ui 的 `Hud` |
| 只給動作描述的戰鬥（A11、A12、A14） | characters 寫每個動作的描述 | battle 限制指令、回合與變招 | ui 改顯示；輸了接劇情在 app 的 `BattleMode` |
| 劇情給招式（B6） | content/story 標明給什麼 | characters 的 `Progress` | app 播完時套用，save 存 |
| 進場鏡頭（A15） | content/story 或 content/maps 標明時機 | — | render 的 `Stage`、`WorldView`，app 的 `Field` |
| 半身像與表情（A10） | content/story 每句加表情 | — | ui 的 `Hud` |
| 城鎮色調，取代四季 | content/maps 的 `season` | — | `render/theme.ts` |
| 停燈、定點操作（A4、A7、A8） | content/story | content/story 開新檔，照 `Tour` 的寫法 | app 加一個場面 |

## 已知錯誤

先知道就好，修的時候再看各模組的說明。

- 戰鬥收尾時按方向鍵，整頁卡死 → [ui](src/ui/CLAUDE.md)
- 對話沒播完就離開，那段劇情不會再出現 → [app](src/app/CLAUDE.md)
- 對話中按 1～4 會直接換章，那段對話不算看過 → [app](src/app/CLAUDE.md)

## 寫法

- 註解、介面文字、測試名稱都用繁體中文；註解只寫「為什麼」。
- 引用要寫 `.ts` 副檔名，只用到型別時寫 `import type`。不用 `enum` 與建構子參數屬性，因為 Node 會直接執行這些 `.ts` 檔（`scripts/`、skill 的工具）。
- 已公開後，不要改景點名稱與劇情段落、敵人配置、裝備、道具、章節的 id：它們寫在玩家存檔裡。
- 內容該長什麼樣子由 skill 決定：`story-design` 劇情、`character-design` 人物與戰鬥規則、`map-design` 地圖、`hd2d-art-style` 畫風、`equipment-design` 裝備。說明檔只講程式怎麼接。
- 加新模組：建資料夾、`index.ts`、`CLAUDE.md`，並登記到 `MAY_USE`。

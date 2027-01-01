# 《不還客》

單人武俠劇情遊戲，HD-2D 風格的網頁遊戲：Three.js 畫場景，HTML／CSS 疊在上面當介面，沒有後端。

**現況**：第一鎮霧嶺村（1-1～1-10 與章末）能從標題玩到結束，人物是定案的像素圖（`public/characters/`）。早期的「四季」原型（春夏秋冬四張圖、暫定劇情）留著當測試，只從 `?map=` 進得去；看到四季的內容，**規則照用，名字、造型、劇情不要沿用**。
進度與順序見 [docs/roadmap.md](docs/roadmap.md)，第一鎮要做的功能見 [09-systems.md](docs/story-drafts/ch1-production/09-systems.md)。

**動手前先看 [docs/lessons.md](docs/lessons.md)**：做第一鎮踩過的坑，開頭有「正要做什麼 → 看哪幾條」的表。修好新的問題後補一條。

## 指令

| 指令 | 用途 |
|---|---|
| `npm run dev` | 開發版。`?map=spring` 跳過標題直接進圖，`&auto=1` 自動行走；`?act=<關卡 id>` 直接從那一關開始；帶這兩種參數時不讀寫存檔。跳章按鈕、數字鍵、自動行走只有帶參數（或 `?dev=1`）才有 |
| `npm run check` | 型別檢查＋全部測試，約兩秒。**每次改完都跑** |
| `npx vitest run tests/flow.test.ts` | 只跑一個測試檔 |
| `npm run build` | 型別檢查＋輸出正式版到 `dist/`，連同離線用的 `sw.js` |
| `npm run map:preview -- spring` | 在終端機看地圖 |
| `npm run publish:web` | 產生公開版並檢查；加 `-- --push` 才推到 GitHub，網頁會自動更新 |

開發版的主控台可以用 `game` 查看狀態，例如 `game.session.walker.cell`。

## 公開與不公開

有兩個 GitHub repo：

| repo | 內容 | 怎麼推 |
|---|---|---|
| `The-Wayfarer-private`（私人，遠端 `origin`） | 完整紀錄，備份與換電腦開發用 | `git push` |
| `The-Wayfarer`（公開，會更新網頁） | 公開版，由 `scripts/publish.ts` 從完整紀錄產生，只含它的 `PUBLIC` 清單 | `npm run publish:web -- --push` |

- `docs/`、`.claude/` 有後面的劇情，不公開。不要把公開的 repo 加成遠端，也不要用 `git push` 推到那裡。
- 會公開的檔案（`src/` 的註解、測試、`README.md`、各 `CLAUDE.md`）與動到它們的提交說明，不要寫玩家還玩不到的劇情。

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
| [content/acts](src/content/acts/CLAUDE.md) | 一關怎麼進行：步驟、角色走位、旗標 | content/maps |
| [content/story](src/content/story/CLAUDE.md) | 章節與每一關的內容、劇情段落、觸發條件、景點進度 | content/acts content/maps |
| [content/dialogue](src/content/dialogue/CLAUDE.md) | 一段對話怎麼播 | content/acts |
| [save](src/save/CLAUDE.md) | 存檔格式、檢查、轉版 | characters content/acts content/maps content/story core items |
| [pwa](src/pwa/CLAUDE.md) | 離線能玩、換新版、加到主畫面 | 無 |
| [render](src/render/CLAUDE.md) | 所有 3D 畫面：主題、立牌、建物、地形、鏡頭、後製 | characters content/maps core items |
| [ui](src/ui/CLAUDE.md) | 介面：對話框、戰鬥面板、背包、選單、標題 | battle characters content/dialogue content/acts content/story core items render save |
| [app](src/app/CLAUDE.md) | 把全部接起來：場面切換、輸入、何時存檔 | 全部 |

引用規則由 `tests/modules.test.ts` 自動檢查，允許表就是裡面的 `MAY_USE`：

- 跨模組只從對方的 `index.ts` 引用；同模組內直接引用檔案，不繞 `index.ts`。
- 規則與資料（battle、characters、content、items、save、skills）不碰 Three.js 與瀏覽器，才能在 Node 測試。`app` 裡也只有 `app/main.ts` 能碰瀏覽器。
- `app` 裡只有 `app/main.ts`、`app/field.ts` 真的載入 render、ui 與 pwa，`app/field.ts` 又只由 `app/main.ts` 載入；其餘用 `import type`。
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
| 加一場比武（只給動作描述） | characters 的 `bout` → content/story 用 `duel` 步驟 |
| 調戰鬥難度 | battle 的 `BALANCE`、characters 的數值 |
| 加畫面、按鍵、流程 | app |
| 加一種走路中的互動（停燈、按一下、數茶…） | content/acts 加步驟；內容寫在 content/story |
| 加一個人的半身像或表情 | 圖放 `public/portraits/`，登記在 `src/ui/portraits.ts`；對白寫 `face` |
| 改介面排版 | ui 與根目錄的 `index.html` |
| 改分享連結的預覽文字與圖 | `index.html` 的 `og:` 標籤、`public/share-1.jpg` |

## 測試

- **手機是正式平台**：每一關都要在橫式手機尺寸（844×390 與 667×320）上從頭實玩過，才算完成。
- **測規則**：`tests/flow.test.ts`、`tests/session.test.ts`、`tests/save.test.ts` 用測試專用的小世界（`tests/support/tiny-world.ts`），不受正式內容影響。加流程規則的測試時照著用，不要寫死正式內容的名單、座標或步數。
- **測內容**：只改資料時會跑到的是 `tests/{content,maps,dialogue,battle,boss,inventory}.test.ts`（設定、走得到、平衡），以及 `tests/playthrough.test.ts`（第一章能從標題自動走完）。這些失敗，先檢查剛加的資料。

### 手機實玩要這樣測

真的 iPhone 上出過「發燙、停住、走不過去」，當時的自動測試全過。所以：

- **用搖桿走，不要只用點地面**：點地面會自己找路繞過人，搖桿不會。有 `points` 的關卡要加進 `tests/stick-walk.test.ts`。
- **要玩家「放開不要動」時，提示要直接寫出來**：只寫劇情的話，用搖桿的人會一直推、一直重來。
- **玩家不能動的段落也要一直碰螢幕**：真人的手不會停。劇情安排的走路曾被手指碰一下就取消，整關永遠停住；規則在 `tests/scripted-walk.test.ts`。
- **開著畫面、照真實速度跑**：關掉繪製或快轉只能證明流程走得通，測不出停頓與發燙。回報時要寫明是哪一種。
- **玩到一半不能重編著色程式**：不要在途中開關影子、增減光源、改取樣數。改到畫質或燈光時，要量切換那一格花多久、`linkProgram` 有沒有被呼叫。
- **擋掉手勢就要留退路**：畫面被放大以後，兩指縮小也被我們擋著，玩家回不到原尺寸。縮放要從載入前就擋，萬一放大了要自己彈回來（`src/core/viewport.ts`）。
- **說話的人與主角前面不能站人**：同一直行會疊成一個人。新關卡加進 `tests/standing.test.ts`；半身像會蓋住畫面左邊四分之一。
- **旁白說的，畫面上要看得到**：燈、手上的東西、人走了沒，逐句對一次；輸掉、選錯的路也要看。
- **站著的人不能擋在目標之間的路上**；玩家不能動的段落要有提示，不然會以為當機。
- 模擬的手機測不出發燙與真實格數，要請使用者用 iPhone 確認，沒確認前不要說修好了。

## 接下來的新功能放哪裡

都還沒做。編號是 [09-systems.md](docs/story-drafts/ch1-production/09-systems.md) 的編號，各模組說明的「還沒做的」有自己那一份。

| 功能 | 資料 | 規則 | 流程與畫面 |
|---|---|---|---|
| 第二座鎮 | content/maps 的 `Town`、`BuildKind`，content/story 開新資料夾 | — | `render/tones.ts`、`render/town/` |

## 寫法

- 註解、介面文字、測試名稱都用繁體中文；註解只寫「為什麼」。
- 引用要寫 `.ts` 副檔名，只用到型別時寫 `import type`。不用 `enum` 與建構子參數屬性，因為 Node 會直接執行這些 `.ts` 檔（`scripts/`、skill 的工具）。
- 已公開後，不要改景點名稱與劇情段落、敵人配置、裝備、道具、章節的 id：它們寫在玩家存檔裡。
- 內容該長什麼樣子由 skill 決定：`story-design` 劇情、`character-design` 人物與戰鬥規則、`map-design` 地圖、`hd2d-art-style` 畫風、`equipment-design` 裝備。說明檔只講程式怎麼接。
- 加新模組：建資料夾、`index.ts`、`CLAUDE.md`，並登記到 `MAY_USE`。

# app：把全部接起來

**負責**：開機、目前是哪個場面、怎麼換場面、輸入轉給誰、何時存檔、這一輪的進度。
**不負責**：戰鬥規則（`battle`）、劇情該播哪段（`content/story`）、畫面長相（`render`）、介面排版（`ui`）。

| 檔案 | 內容 |
|---|---|
| `main.ts` | 建好所有零件、綁網頁事件、開始迴圈。不放規則 |
| `session.ts` | `Session`：第幾章、站在哪、誰還在、看過什麼、身上有什麼；讀檔、`snapshot()`、勝敗逃的結算 |
| `field.ts` | `Field`：場上的 3D 模型、鏡頭看哪、格子與畫面座標換算、點到了誰。只照吩咐擺放，不決定發生什麼事 |
| `game.ts` | `Game`：場面切換、黑幕、按鍵、存檔時機 |
| `modes/mode.ts` | `Mode` 是場面的介面；`Director` 是場面能向 `Game` 要求的事 |
| `modes/act.ts` | 照關卡走：輸入交給 `content/acts` 的 `ActRun`，它要求換場面時就換。按住滑鼠往那裡走、點一下走過去也在這裡 |
| `modes/picture.ts` | 全螢幕看圖 |
| `modes/duel.ts` | 走著走著就地比武，輸贏都往下走 |
| `modes/{title,explore,dialogue,battle}.ts` | 標題、四季原型的走路、對話、戰鬥 |

可以引用所有模組，但只有 `main.ts` 與 `field.ts` 真的載入 `render`、`ui`、Three.js，其餘用 `import type`。這樣 `tests/flow.test.ts` 才能在 Node 裡用空的畫面跑完整個流程。

## 場面怎麼切換

同一時間只有一個場面。場面之間不互相引用，一律呼叫 `Director`：

| 從 → 到 | 呼叫 | 方式 |
|---|---|---|
| 走路 → 對話 | `play(事件, 播完做什麼)`，沒有劇情可播時回傳 `false` | 立刻 |
| 對話 → 走路 | `walk()` | 立刻 |
| → 戰鬥 | `fight(敵人)` | 黑幕 |
| 戰鬥 → 走路 | `cutToWalk(在全黑時做的事)`；戰勝劇情在裡面呼叫 `play`，亮起來就在播 | 黑幕 |
| 關卡中 → 對話 | `say(對白, 播完做什麼)` | 立刻 |
| 關卡中 → 比武 | `duel(對手, 打完做什麼)` | 立刻 |
| 關卡中 → 看圖 | `show(圖, 看完做什麼)`；從選單重看是 `Game.review()` | 立刻 |
| → 下一關 | `nextAct()`；下一關寫了 `seamless` 就不用黑幕 | 黑幕或立刻 |
| → 另一章 | `travel(第幾章)` | 黑幕 |
| ↔ 標題 | `Game` 自己的 `begin()`、`toTitle()` | 黑幕 |

黑幕由 `Game.cut()` 處理，順序固定：全黑 → 換場面 → 解除 `busy` → 存檔 → 亮起。
背包與系統選單**不是場面**，是蓋在上面的暫停（`Game.paused`）。

每個場面用 `allows` 寫明自己允許哪些共用操作。目前是：

| | 自動行走 `auto` | 存檔 `save` | 系統選單 `system` | 背包 `bag` | 換章 `travel` |
|---|---|---|---|---|---|
| 標題 | | | | | |
| 走路（四季） | 可 | 可 | 可 | 可 | 可 |
| 關卡 | | 可 | 可 | | 可 |
| 對話 | 可 | 可 | 可 | | |
| 戰鬥 | 可 | | | | |

黑幕中只剩自動行走開關，以及 `moveCursor`、`cancel` 兩個按鍵還會傳到場面。

## 常見工作

**加一個場面**
1. 在 `modes/` 新增檔案，實作 `Mode`：`allows` 與 `update` 必寫，其餘用到才寫。建構子只收 `Director`（要讀方向鍵再加 `Input`，照 `modes/explore.ts`）。
2. 用 `begin(...)` 放進場需要的資料；在 `exit()` 收掉自己的介面。
3. `Game` 加一個欄位建立它，再加一個進場方法。立刻切換：`begin` → `this.to(它)`；要黑幕：包在 `this.cut()` 裡，最後呼叫 `this.settle()` 讓鏡頭就位（照 `fight()`）。
4. 別的場面要能叫出它，就把進場方法加進 `Director`。
5. 需要新的介面元件：在 `ui` 做好，`main.ts` 建立，經 `Parts` 傳入。
6. 在 `tests/flow.test.ts` 的「每個場面能做什麼」加一列。

**加按鍵**：`Game.bind()`。**加要存檔的東西**：放進 `Session`，再照 [save 的說明](../save/CLAUDE.md)。**加走路中會觸發的事**：`ExploreMode.update()`，注意順序就是優先順序。

## 不能破壞的規則

- 跳章、自動行走只在 `Parts.dev` 為真時綁定。
- 關卡章節每進一關就存檔，存的是那一關的開頭（`Session.snapshot`），不是現在站的位置。
- 對話播完的順序：記為看過 → 回到走路 → 執行「接著做什麼」→ 存檔。提前存檔會多存一次。
- 回標題要先關自動行走再切換，否則按鈕文字會停在「停止自動行走」。
- 換地圖時，主角模型要先離開舊場景再釋放（`Field.load`）。
- 讀檔時站在敵人旁邊，要當成剛逃離（`Session.enter`），否則一讀檔就開戰。
- 對話中不能換章，否則正在播的劇情與它後面接的事會一起丟掉。
- 景點與戰勝在播劇情前就先存檔。播到一半離開時，讀檔後由 `Session.owed()` 找出還沒播完的那一段補播。
- `Session` 只放事實，不放要顯示的文字；訊息由場面組成。
- `field.stage`、`session.walker` 保留可讀，開發時靠主控台的 `game` 除錯。

## 測試

`tests/session.test.ts`（進度與結算）、`tests/flow.test.ts`（從標題自動跑到第二章、各場面能做什麼、換場面的順序與存檔時機）。兩個都用測試專用的小世界；`tests/support/play.ts` 是空的畫面與介面，寫新的流程測試直接用它的 `start()`。正式內容走不走得完，在 `tests/playthrough.test.ts`。

## 還沒做的

- **對話選項**（B1）：`DialogueMode` 加 `moveCursor` 與選定後的處理，不必另開場面。
- **劇情給招式、道具**（B6）：`DialogueMode` 播完時，把段落上寫的東西交給 `Session`。
- **進場鏡頭**（A15）：`Field` 讀 `ActRun.view`，交給 `Stage`。

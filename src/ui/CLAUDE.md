# ui：介面

**負責**：疊在畫面上的 HTML 介面：把狀態顯示出來，把按鈕轉成回呼。
**不負責**：決定按下去發生什麼事（`app`）、任何規則。例外是背包：`Menu` 直接呼叫 `Progress` 的 `toggleGear`、`useItem`，因為只動到身上的東西，不換場面。

| 檔案 | 內容 |
|---|---|
| `hud.ts` | `Hud`：章節名、目標、互動提示、對話框、戰鬥面板、訊息、黑幕 |
| `menu.ts` | `Menu`：背包與裝備視窗 |
| `system-menu.ts` | `SystemMenu`：設定、回到標題 |
| `title-screen.ts` | `TitleScreen`：標題畫面 |
| `focus.ts` | 視窗裡用方向鍵移動焦點 |
| `cursor.ts` | 指令游標移到下一個能用的選項 |
| `style.css` | 全部樣式，由 `app/main.ts` 載入 |

**元素寫在根目錄的 `index.html`**，這裡用 `id` 取用；少數清單（指令、背包、設定、章節鈕）由程式產生。

可以引用：`battle`、`characters`、`content/dialogue`、`content/story`、`core`、`items`、`render`（只有 `iconFor`）、`save`。

## 常見工作

- **顯示新的東西**：`index.html` 加元素 → `hud.ts` 加 `setXxx()` → `app` 的場面在 `draw()` 呼叫。每格都會呼叫，所以內容沒變就不要寫入。
- **加按鈕**：`Hud` 加 `onXxx` 回呼，`app/game.ts` 的 `bind()` 接上，並配一個按鍵。
- **加視窗**：用 `<dialog>`，照 `menu.ts`：有 `open`、`onClose`，方向鍵用 `arrowFocus`。`app/main.ts` 建立後經 `Parts` 傳給 `Game`，並加進 `Game.paused`。
- 樣式與紙墨介面的規格：`hd2d-art-style` 的 [ink-ui.md](../../.claude/skills/hd2d-art-style/references/ink-ui.md)。

## 不能破壞的規則

- 戰鬥面板的血量、氣、預告讀 `BattleScene`，不讀 `Battle`，否則會比畫面早一步爆雷。
- 按過的按鈕要 `blur()`，否則空白鍵與 Enter 會再按一次，而不是傳給遊戲。
- 找「下一個能用的」一定要有上限（`cursor.ts` 最多找一圈）。分出勝負後指令全部不能用，沒有上限會讓整頁卡死。
- 對話框給報讀器的是整句（`line-full`），不跟著逐字更新。
- 手機直式也要能用；尺寸用 `Stage` 的畫面大小或元素自己的寬度算，不用 `window.innerWidth`。

## 測試

`tests/cursor.test.ts`（指令游標）。其餘沒有自動測試；`tests/flow.test.ts` 用空的替身代替這個模組，所以加方法不必改那裡。

## 還沒做的

- **對話選項**（B1）：`setDialogue` 畫出選項與游標；選了哪個由 `content/dialogue` 決定。
- **半身像與表情**（A10）：對話框加圖。圖檔放 `public/`（還沒有這個資料夾），哪個表情寫在台詞上。
- **只給動作描述的戰鬥**（A11）：拿掉 `INTENTS` 的「下一步：重擊」，改成「？」加一行描述，再加每回合一句結果。
- **浮字、目標文字、一行系統字**（A5、A1、A19），全螢幕圖、讀信、小冊（A9、B4、B14）。
- 換紙墨介面時，把戰鬥面板從 `hud.ts` 分出去。

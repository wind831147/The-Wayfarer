# ui：介面

**負責**：疊在畫面上的 HTML 介面：把狀態顯示出來，把按鈕轉成回呼。
**不負責**：決定按下去發生什麼事（`app`）、任何規則。例外是背包：`Menu` 直接呼叫 `Progress` 的 `toggleGear`、`useItem`，因為只動到身上的東西，不換場面。

| 檔案 | 內容 |
|---|---|
| `hud.ts` | `Hud`：章節名、目標、互動提示、對話框、戰鬥面板、訊息、黑幕 |
| `act-panel.ts` | `ActPanel`：照關卡走時的目標、浮字、提示、按鍵、大字面板（原地對練與比武共用）。讀 `ActRun` 的狀態畫出來 |
| `ink.ts` | `InkView`：招式的水墨演出（招名、墨痕、墨點竹葉、吸氣的墨圈）。只用 CSS 動畫，播完自己拿掉 |
| `log-dialog.ts` | 回看這一關說過的話，從系統選單打開 |
| `picture-view.ts` | 全螢幕的小人圖，一格一格看 |
| `portraits.ts` | `PORTRAITS`：誰的哪個表情用哪張半身像。`PortraitView`：對話框左邊的那張圖；`portraitScale` 算放多大 |
| `asset.ts` | `public/props/` 裡一張圖的網址 |
| `menu.ts` | `Menu`：背包與裝備視窗 |
| `system-menu.ts` | `SystemMenu`：設定、回到標題 |
| `move-dialog.ts`、`save-note.ts` | `MoveDialog`：搬移進度，貼上只先看，確認才換；剪貼簿被拒絕時改用框。`describeSave`：一份進度玩到哪裡 |
| `guide-dialog.ts` | `GuideDialog`：怎麼加到主畫面、怎麼從 LINE、Facebook 換瀏覽器。步驟寫在 `index.html` 的 `[data-guide]` |
| `title-screen.ts`、`ending-screen.ts` | `TitleScreen`：標題畫面。`EndingScreen`：全黑一行字，字浮出來後才收按鍵 |
| `sounds.ts` | `Sounds`：程式合成的短音效，`play(id)`；沒有登記的 `id` 不出聲。切走時 `sleep()`，回來 `resume()`；iPhone 要到手指放開才准出聲，被來電搶走後的狀態也不是 `suspended`，所以只看是不是 `running` |
| `focus.ts` | 視窗裡用方向鍵移動焦點 |
| `cursor.ts` | 指令游標移到下一個能用的選項；大場比武與招式頁的上下鍵照畫面位置走 |
| `style.css` | 全部樣式，由 `app/main.ts` 載入 |

**元素寫在根目錄的 `index.html`**，這裡用 `id` 取用；少數清單（指令、背包、設定、章節鈕）由程式產生。

可以引用：`battle`、`characters`、`content/acts`、`content/dialogue`、`content/story`、`core`、`items`、`render`（只有 `iconFor`）、`save`。

## 常見工作

- **顯示新的東西**：`index.html` 加元素 → `hud.ts` 加 `setXxx()` → `app` 的場面在 `draw()` 呼叫。每格都會呼叫，所以內容沒變就不要寫入。
- **加按鈕**：`Hud` 加 `onXxx` 回呼，`app/game.ts` 的 `bind()` 接上，並配一個按鍵。
- **加視窗**：用 `<dialog>`，照 `menu.ts`：有 `open`、`onClose`，方向鍵用 `arrowFocus`。`app/main.ts` 建立後經 `Parts` 傳給 `Game`，並加進 `Game.paused`。
- **加半身像**：照 `docs/art-samples/README.md` 輸出到 `public/portraits/<人>/<表情>.png`（156×188，頭與底邊的位置固定），登記到 `PORTRAITS`，再把對白的 `face` 寫成登記的那個字。`平常` 是沒寫 `face` 時用的，每個人都要有；沒畫平常就指到最接近的一張。`public/` 會公開，只放對白真的用到的。
- 樣式與紙墨介面的規格：`hd2d-art-style` 的 [ink-ui.md](../../.claude/skills/hd2d-art-style/references/ink-ui.md)。

## 不能破壞的規則

- 戰鬥面板的血量、氣、預告讀 `BattleScene`，不讀 `Battle`，否則會比畫面早一步爆雷。
- 按過的按鈕要 `blur()`，否則空白鍵與 Enter 會再按一次，而不是傳給遊戲。
- 找「下一個能用的」一定要有上限（`cursor.ts` 最多找一圈）。分出勝負後指令全部不能用，沒有上限會讓整頁卡死。
- 對話框給報讀器的是整句（`line-full`），不跟著逐字更新。
- 照關卡走時，頭上只有浮字，畫面下方中央只有提示與按鍵，左上只有目標；對白出現時全部收起來。加新東西時不要疊上去。
- 標題、選單與照關卡走的畫面是紙墨樣式；四季原型的對話框、背包、戰鬥面板維持深色，紙墨的寫在 `body.story` 底下。
- 半身像一開始就全部載入、疊在同一個位置，換人只切換哪一張看得見。不要改成換 `src`，那樣會空一格。
- 半身像放大後，圖上一點一定是整數個螢幕點（`--dot`）。對話框幾乎和畫面一樣寬，字的寬度才不會變少，圖也才靠邊；旁白與有人說話時，紙的位置大小一樣。
- 半身像上緣可以高出對話框；`dialogueTop` 只算紙，鏡頭不替半身像讓位。所以劇情指定鏡頭（`look`）時，說話的人不要站在畫面最左邊四分之一。
- 提到怎麼操作的字要有兩種寫法：鍵盤滑鼠（`.by-keys`）與手指（`.by-touch`），`body.touch` 決定留哪一種。手機有搖桿，提示另外寫 `stick`；手機接上鍵盤就換回鍵盤的寫法。
- 按鍵按著的是哪一隻手指要記下來（`ActPanel.finger`）：左手放開搖桿，不能算右手放開按鍵。
- 逐字顯示時，還沒出現的字先佔位子（`line-rest`），換行才不會跳。對白與浮字只在標點換行，不拆開詞。
- 看得到的東西都放在 `index.html` 的 `#screen` 裡，用 `position: absolute` 與 `cqw`、`cqh`；手機直拿時整個容器會轉。程式要寬高時讀 `#screen` 的 `clientWidth`。
- `<dialog>` 在最上層，不會跟著容器轉，由 `.phone dialog` 自己置中、轉 90 度；新的視窗照樣有效，不要另寫 `margin: auto` 以外的位置。
- 手機的排版全部寫在 `style.css` 最後一段的 `.phone` 底下；`@container desk` 是電腦縮窄的視窗與平板，兩邊互不影響。手機橫著高只有 320～430：按鈕至少 48 點，字至少 15，不用捲；貼邊的東西用 `--west`、`--east`、`--foot`、`--top` 讓開瀏海與底部橫條（手機轉過來時四邊已經換好）。
- 手機比武時，動作與體力在上面一條紙，左下防禦、右下攻擊，中間留給兩個人；以後的招式排在攻擊旁邊。人能站的那一段由 `ActPanel.boutRoom` 告訴鏡頭。
- 手機上手指不捲動畫面；真的要捲的加 class `scroll`。

## 測試

`tests/cursor.test.ts`（指令游標）、`tests/sounds.test.ts`（何時准出聲、切走再回來）、`tests/portraits.test.ts`（哪句話用哪張、放多大）；`tests/pictures.test.ts` 檢查關卡裡每句話都有對得上的半身像、沒有多放。其餘沒有自動測試；`tests/flow.test.ts` 用空的替身代替這個模組，所以加方法不必改那裡。

## 還沒做的

- **對話選項**（B1）：`setDialogue` 畫出選項與游標；選了哪個由 `content/dialogue` 決定。
- 讀信、小冊（B4、B14）。
- 換紙墨介面時，把戰鬥面板從 `hud.ts` 分出去。

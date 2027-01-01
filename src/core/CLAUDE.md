# core：底層工具

**負責**：和遊戲內容無關的東西。
**不負責**：任何規則、按鍵代表什麼（`app/game.ts` 的 `bind()`）。

| 檔案 | 內容 |
|---|---|
| `input.ts` | `Input`：目前按著的方向與跑步、`holding(按鍵)`、滑鼠或手指按在哪 `pointer`、`onPress(按鍵, 做什麼)`、全部放開 `release()` |
| `stick.ts` | `Stick`：手機搖桿的規則，手感在 `STICK`。平板與電腦的 `Input.stick` 是 `null` |
| `viewport.ts` | `Viewport`：整個遊戲的容器。是不是手機、有沒有轉過來、手指按在容器的哪裡 |
| `loop.ts` | `startLoop`：規則固定每秒 60 格（`FIXED_DT`），畫面依螢幕更新率內插 |
| `pace.ts` | `Pace`：量每秒格數，一直太慢就說「該降一級畫質」。手機與電腦都用；玩家自己選過畫質或景深模糊，這一次就不再改。電腦下一步降哪一項看 `settings.ts` 的 `easier` |
| `random.ts` | `createRng(種子)`、`hash2(x, z)`、`noise2`：同樣的輸入永遠得到同樣的結果 |
| `settings.ts` | 畫質、文字速度、景深模糊、聲音；選項在 `CHOICES` |
| `storage.ts` | `browserStorage()`：瀏覽器禁止儲存時回傳 `null`，不丟例外 |

不引用任何模組。

## 常見工作

- **加設定項目**：`CHOICES` 與 `defaultSettings` 各加一項 → `ui/system-menu.ts` 的 `LABELS` 補文字 → 在用到的地方讀。型別檢查會指出漏掉的地方。
- **加按鍵**：不是改這裡，是 `app/game.ts` 的 `bind()`。
- 要能重現的亂數用 `createRng`；依座標決定的變化用 `hash2`。

## 手機橫著玩

手機一律橫版：直著拿時，`#screen` 整個順時針轉 90 度，開了直向鎖定也能玩。平板與電腦（含縮窄的視窗）不轉。

- 是不是手機只看觸控與整台裝置的短邊，不看瀏覽器報的名字。`body` 會掛上 `phone`、`turned`；電腦的視窗太矮時掛 `short`，選單改排兩欄。
- 事件的 `clientX`、`clientY` 是實體畫面的位置，一律經過 `Viewport.inside()`；元素的 `clientWidth`、`offsetTop` 不受旋轉影響，直接用。
- 尺寸只由樣式表照容器算（`cqw`、`cqh`），程式只切換 `turned`，轉動的那一刻才不會慢一格。

## 不能破壞的規則

- 不用 `window.innerWidth`、`100vw`、`dvh`、`@media (max-width)`：手機轉過來時長短邊相反。`tests/viewport.test.ts` 會擋。
- 同一個按鍵只能有一個 `onPress`，後註冊的會蓋掉前面的。
- 焦點在按鈕上時，空白鍵與 Enter 留給按鈕。
- 視窗失去焦點、切走、轉動手機、來電打斷時都要 `release()`，否則角色會自己一直走。
- 搖桿放開就停，不能有慣性：第一關躲燈籠時，多走一步就被看見。
- 同時有好幾隻手指，放開哪一隻要看 `pointerId`，不能「有人放開就全部放開」。
- **不要改 `random.ts` 的算法**：所有地圖與貼圖的樣子都跟著它，`docs/art-samples/` 的樣張也用它。
- 儲存鍵 `four-seasons:settings` 不要改名。

## 測試

`tests/save.test.ts` 的「設定」、`tests/stick.test.ts`（搖桿、好幾隻手指、被打斷）、`tests/viewport.test.ts`（手機的判斷、座標換算、尺寸都問容器）、`tests/pace.test.ts`。

## 還沒做的

- 音樂與正式音效：現在只有 `ui` 的合成短音，內容多了會是新模組。

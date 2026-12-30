# core：底層工具

**負責**：和遊戲內容無關的東西。
**不負責**：任何規則、按鍵代表什麼（`app/game.ts` 的 `bind()`）。

| 檔案 | 內容 |
|---|---|
| `input.ts` | `Input`：目前按著的方向與 Shift、`onPress(按鍵, 做什麼)` |
| `loop.ts` | `startLoop`：規則固定每秒 60 格（`FIXED_DT`），畫面依螢幕更新率內插 |
| `random.ts` | `createRng(種子)`、`hash2(x, z)`、`noise2`：同樣的輸入永遠得到同樣的結果 |
| `settings.ts` | 畫質、文字速度、景深模糊；選項在 `CHOICES` |
| `storage.ts` | `browserStorage()`：瀏覽器禁止儲存時回傳 `null`，不丟例外 |

不引用任何模組。

## 常見工作

- **加設定項目**：`CHOICES` 與 `defaultSettings` 各加一項 → `ui/system-menu.ts` 的 `LABELS` 補文字 → 在用到的地方讀。型別檢查會指出漏掉的地方。
- **加按鍵**：不是改這裡，是 `app/game.ts` 的 `bind()`。
- 要能重現的亂數用 `createRng`；依座標決定的變化用 `hash2`。

## 不能破壞的規則

- 同一個按鍵只能有一個 `onPress`，後註冊的會蓋掉前面的。
- 焦點在按鈕上時，空白鍵與 Enter 留給按鈕。
- 視窗失去焦點時要清空按著的鍵，否則角色會自己一直走。
- **不要改 `random.ts` 的算法**：所有地圖與貼圖的樣子都跟著它，`docs/art-samples/` 的樣張也用它。
- 儲存鍵 `four-seasons:settings` 不要改名。

## 測試

`tests/save.test.ts` 的「設定」。

## 還沒做的

- **依關卡關掉跑步鍵**（A19）：由 `app` 的走路場面決定要不要理會 `input.running`，不必改這裡。
- **按住、跟著節奏按**（A8、B12）：`Input` 目前沒有「放開」的通知，需要時在這裡加。
- 音樂音效：還沒有，會是新模組。

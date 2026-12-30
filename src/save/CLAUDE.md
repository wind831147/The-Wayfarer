# save：存檔

**負責**：存檔的格式、讀取時的檢查與修補、轉版、寫進瀏覽器。
**不負責**：何時存（`app/game.ts` 的 `save()`）、內容怎麼產生（`app/session.ts` 的 `snapshot()`）、設定（`core/settings.ts`，另一個儲存鍵）。

只有一個檔 `save.ts`：`SaveData`、`parseSave`、`SaveStore`、`SAVE_VERSION`。
可以引用：`characters`（`ProgressData`）、`content/maps`、`content/story`、`core`、`items`。只用來檢查 id 還在不在。

## 常見工作

**加一個要存的欄位**
1. 主角的成長類：加在 `characters` 的 `ProgressData`；其他：加在 `SaveData`。
2. `parseSave` 補上檢查與預設值。**舊存檔沒有這個欄位，也要讀得進來**。
3. `app/session.ts` 的 `snapshot()` 存出、`restore()` 套回。成長類的套用在 `Progress.restore()`。
4. `tests/save.test.ts` 補「舊存檔」與「壞掉的值」；`tests/session.test.ts` 有「存出再讀回相同」。

只是多一個可省略的欄位，不用改版本。改變欄位**意義**時，`SAVE_VERSION` 加一，並在 `MIGRATIONS` 補轉換。

## 不能破壞的規則

- 讀檔永遠不丟例外：讀不懂回傳 `broken`，並先備份原文。
- 存檔引用到已移除的裝備、景點等，只略過那一項，不讓整份報廢。
- 儲存鍵 `four-seasons:save` 不要改名，改了玩家的進度就不見。
- 一律經過 `parseSave` 才能用；不要直接相信 `localStorage` 的內容。

## 測試

`tests/save.test.ts`。

## 還沒做的

- **旗標**（A16）、劇情給的招式（B6）、信與小人圖（B15）：新增欄位，照上面的步驟。預定的欄位在 [multi-playthrough.md](../../docs/story-drafts/multi-playthrough.md) 的「存檔要多記什麼」。
- **目前在第幾關**（A1）：和 `chapter` 並列；讀到不存在的關卡時，退回該章第一關。
- **沒播完的劇情**：修「對話沒播完就離開」時要存。
- **跨周目紀錄、書籤**：另開儲存鍵，不要塞進這一份。
- 換成霧嶺村後，四季的舊存檔要轉換還是作廢，還沒決定（架構報告建議作廢）。

# save：存檔

**負責**：存檔的格式、讀取時的檢查與修補、轉版、寫進瀏覽器。
**不負責**：何時存（`app/game.ts` 的 `save()`）、內容怎麼產生（`app/session.ts` 的 `snapshot()`）、設定（`core/settings.ts`，另一個儲存鍵）。

| 檔案 | 內容 |
|---|---|
| `save.ts` | `SaveData`、`parseSave`、`SaveStore`、`SAVE_VERSION` |
| `transfer.ts` | 搬移進度：`packSave` 寫成一段文字，`unpackSave` 讀回來，或說出為什麼讀不懂 |

可以引用：`characters`（`ProgressData`）、`content/acts`（`Flags`）、`content/maps`、`content/story`、`core`、`items`。只用來檢查 id 還在不在。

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
- 儲存鍵 `bu-huan-ke:save`（`SAVE_KEY`）不要改名，改了玩家的進度就不見。四季原型的舊存檔在 `four-seasons:save`，不讀也不刪。
- 關卡章節只存「在哪一關」與進關前的旗標，讀檔從那一關的開頭接著玩，所以關中途記的旗標不能存進來。
- 搬來的進度換上之前，原本的先備份到 `REPLACED_KEY`；備份存不進去就不換。玩家可以再換回來。
- 搬移文字的格式是 `BHK1.內容.檢查碼`。改寫法時換一個數字，舊的要照樣讀得懂。認不得的章節或關卡回報「比較新」，不要像平常讀檔那樣從頭開始。
- 一律經過 `parseSave` 才能用；不要直接相信 `localStorage` 的內容。

## 測試

`tests/save.test.ts`。

## 還沒做的

- 劇情給的招式（B6）、信與小人圖（B15）：新增欄位，照上面的步驟。預定的欄位在 [multi-playthrough.md](../../docs/story-drafts/multi-playthrough.md) 的「存檔要多記什麼」。
- **跨周目紀錄、書籤**：另開儲存鍵，不要塞進這一份。

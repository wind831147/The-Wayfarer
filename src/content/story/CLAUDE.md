# content/story：章節與劇情

**負責**：每一章用哪張圖、站哪些人、有哪些敵人與劇情段落；判斷某個事件該播哪一段；景點進度與距離判定。
**不負責**：逐字播放（`content/dialogue`）、事件發生後切換畫面（`app`）。

| 檔案 | 內容 |
|---|---|
| `keepsakes.ts` | 留在身上的東西與可以重看的圖 `KEEPSAKES` |
| `types.ts` | `ChapterDef`（有 `acts` 的照關卡走，沒有的照景點與敵人走）、`StoryBeat`（一段劇情）、`StoryTrigger`（何時播）、`NpcPlacement`、`EnemyPlacement` |
| `story.ts` | `CHAPTERS`：全部內容，陣列順序就是遊玩順序。`draft` 是四季原型，只從開發網址進去；`ending` 是最後一關做完的全黑畫面寫什麼 |
| `wuling/childhood.ts` | 霧嶺村 1-1～1-3：站位、對白、每一步 |
| `wuling/growing.ts` | 霧嶺村 1-4：十歲、十三歲、十六歲三場比武 |
| `wuling/morning.ts` | 霧嶺村 1-5：十八歲的清晨、甕、信、把茶倒完 |
| `wuling/noon.ts` | 霧嶺村 1-6：八戶，三家不分先後；支線「少一顆珠」 |
| `wuling/old-house.ts` | 霧嶺村 1-7：竹林裡的老宅 |
| `wuling/reckoning.ts` | 霧嶺村 1-8：曬場、墳前 |
| `wuling/night.ts` | 霧嶺村 1-9、1-10 與章末 |
| `wuling/write.ts` | 寫一關時常用的短寫法（`say`、`said`、`go`、`when`…），新的關卡用這一份 |
| `story-director.ts` | `StoryDirector.pick`：這個事件該播哪一段；`seen` 記住播過的 |
| `chapter-map.ts` | 建立章節地圖，以及碰到敵人、找得到誰說話、該站哪一格 |
| `tour.ts` | `Tour`：景點去過幾個、是否在休息處、是否走到出口 |

可以引用：`content/acts`、`content/maps`。角色只用 `id` 字串，不引用 `characters`；`id` 是否存在由測試檢查。

## 兩種章節

- **照關卡走**（`acts`）：正式內容都用這種。一關怎麼進行、步驟有哪些，看 [content/acts](../acts/CLAUDE.md)。
- **照景點走**（`npcs`、`enemies`、`beats`）：四季原型，只從開發網址進去。以下的常見工作講的是這種。

## 常見工作

- **加一段劇情**：在章節的 `beats` 加一筆，`trigger` 選時機：`enter` 進場、`waypoint` 到景點、`talk` 對話、`battle` 開戰前、`win` 戰勝後、`exit` 走到出口。完整格式與陷阱見 [data-entry.md](../../../.claude/skills/story-design/references/data-entry.md)。
- **NPC 換台詞**：同一個人寫多段，用 `requires` 列出要先播過的段落。先播最前面還沒播過的，全播過後重複最後一段。
- **加敵人站位**：`enemies` 加一筆，`id` 在這一章內唯一；守路的敵人用 `reach` 加大觸發距離。
- **加一種觸發時機**：`StoryTrigger` 加一種 → `story-director.ts` 的 `sameTrigger`（要比對內容時）→ `app` 在對的時候呼叫 `play({ on: ... })` → `tests/content.test.ts` 補檢查。
- 台詞怎麼寫由 `story-design` skill 決定。現在的四章是**已作廢的暫定內容**。

## 不能破壞的規則

- `talk` 以外的事件，每段只播一次；播**完**才算看過。
- 每個 NPC 至少有一段不帶 `requires` 的 `talk`。
- `number` 從 1 連續編號；同一章同一人只能放一次。
- 段落、章節、敵人配置的 `id` 寫在玩家存檔裡，公開後不要改。

## 測試

`tests/content.test.ts`（引用都存在、`requires` 不會卡死）、`tests/dialogue.test.ts`（選段規則、NPC 走得到）、`tests/battle.test.ts`（敵人走得到、觸發距離）、`tests/playthrough.test.ts`（第一章能自動走完、主線順序）。

## 還沒做的

以 [09-systems.md](../../../docs/story-drafts/ch1-production/09-systems.md) 為準，那裡有「一段對白要存的資料」欄位表：

- **輸了接劇情**（A12）：`StoryTrigger` 加 `lose`。
- **調查點**（A6）：現在只有景點，走近就觸發。要另外一種「按鍵才觸發」的點。
- **同一張圖依時刻換人**（B2）：每個時刻一筆站位資料。
- **第二章**：開新資料夾，照 `wuling/` 的寫法。

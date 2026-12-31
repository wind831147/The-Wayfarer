# characters：角色資料與成長

**負責**：所有人物（主角、NPC、敵人、頭目）的資料、能力計算、升級與體力。
**不負責**：站在哪裡（`content/story`）、怎麼打（`battle`）、怎麼畫（`render`）。

| 檔案 | 內容 |
|---|---|
| `types.ts` | `CharacterDef`、`Intent`（敵人預告）、`BossPhase`、`BoutDef`（比武的描述、結果、喊話） |
| `characters.ts` | `CHARACTERS`：角色資料，鍵值等於 `id`；同檔有 `npc()` 可以少寫欄位 |
| `stats.ts` | `effectiveStats`：基礎能力加裝備 |
| `progress.ts` | `Progress`：主角的等級、經驗、體力、背包、會的招式；`ProgressData` 是其中要存檔的部分 |

可以引用：`items`。

**兩個型別不在直覺的地方**：能力值 `Stats` 在 `items`（裝備也要用，而角色本來就依賴裝備）；敵人預告 `Intent` 在這裡而不在 `battle`（頭目的招式表要用，而戰鬥本來就依賴角色）。

## 常見工作

- **加 NPC**：`CHARACTERS` 加一筆 `npc(id, 名字, 剪影, 主色, [寬, 高])` → 在 [content/story](../content/story/CLAUDE.md) 放進章節的 `npcs`，並至少寫一段不帶 `requires` 的 `talk` 對白。
- **加敵人**：`role: 'enemy'`，填 `ai`（蓄力與架盾的機率）、`exp`、`drops` → 放進章節的 `enemies`；那張地圖要有 `arena`。`npm test` 會自動驗證設定，並模擬平衡；勝率不合格時調數值，注意速度高於主角（10）會先出手。
- **加頭目**：用 `phases` 取代 `ai`，第一階段 `from` 是 1，`charge` 後面必須接 `heavy` → 章節的 `boss` 填它的配置 `id`。
- **加比武的對手**：`phases` 寫出招，`bout` 寫每個動作的描述、結果、喊話，不必寫 `exp` 與 `drops`。同一個人不同年紀登記成不同角色（`yu8`、`ch9`），各有自己的數值。
- **改成長**：`progress.ts` 的 `GROWTH` 與 `expToNext`。
- 造型怎麼定、數值怎麼抓：`character-design` skill；數值標準在 [battle-and-growth.md](../../.claude/skills/character-design/references/battle-and-growth.md)。

## 不能破壞的規則

- 鍵值等於 `id`，小寫英文加連字號。主角固定是 `hero`。
- 一個 `id` 只有一個名字。中途才知道名字的人，登記成兩個角色。
- 體力會帶到下一場；上限降低時目前體力跟著壓低，但穿脫裝備不能補血。
- `Progress.restore()` 要複製傳入的資料，不能和存檔共用同一份陣列。

## 測試

`tests/content.test.ts`（鍵值、裝備存在）、`tests/battle.test.ts`（敵人設定與平衡、成長）、`tests/boss.test.ts`（頭目設定）、`tests/inventory.test.ts`（掉落物存在）、`tests/playthrough.test.ts`（加了敵人後，第一章仍能自動走完）。

## 還沒做的

- **劇情給招式**（B6）：`Progress.skills` 現在只看等級。加一份「劇情學會的」，並放進 `ProgressData`，存檔才會記得。
- **每個年齡固定的能力與會的招式**（B6）：第一鎮沒有經驗與等級，數值表在 [06-battles.md](../../docs/story-drafts/ch1-production/06-battles.md)。
- **角色圖檔**：走路與比武的圖在 `render`的 `PEOPLE`，照 `id` 對應，這裡不用寫。半身像與表情見 [ui](../ui/CLAUDE.md)。

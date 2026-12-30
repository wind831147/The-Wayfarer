# skills：招式資料

**負責**：`SKILLS` 招式表與型別 `SkillDef`（名稱、消耗的氣、說明、效果）。
**不負責**：效果怎麼結算（`battle/battle.ts` 的 `useSkill`）、誰幾級學會（`characters` 的 `skills` 欄位）。

不引用任何模組。

- **加招式**：在 `SKILLS` 加一筆，鍵值等於 `id` → 在角色的 `skills` 填幾級學會。說明文字會直接顯示在按鈕提示與「學會了」的訊息。
- **加新的效果種類**：擴充 `effect` 的型別，再照 [battle 的說明](../battle/CLAUDE.md) 補規則。
- 指令按鈕連同攻擊、防禦、道具、逃跑最多 6 個（手機兩排），所以同時會的招式最多兩招。
- 平衡測試會用到「破勢」`disrupt` 與「回春」`renew`，改 `id` 要一起改 `battle/auto-play.ts`。

測試：`tests/battle.test.ts`。

**還沒做的**：第一鎮的「調息」就是現在的回春（三口氣、回四成），只差改名；劇情給招式（B6）改在 `characters`。

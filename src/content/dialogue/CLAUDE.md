# content/dialogue：播一段對話

**負責**：`Dialogue`——逐字顯示、補完整句、換下一句、播完；`TEXT_SPEED` 是各文字速度每秒幾個字。
**不負責**：選哪一段（`content/story`）、畫出來（`ui/hud.ts` 的 `setDialogue`）、播完做什麼（`app/modes/dialogue.ts`）。

可以引用：`content/acts`（只用型別 `Passage`）。關卡的對白與舊章節的劇情段落都是同一種。

- `update(dt, auto, speed)` 推進時間，`advance()` 是玩家按下一句：字還沒打完先補完，否則換句。
- 自動行走時，每句打完停 1.4 秒自己往下（`AUTO_HOLD`）。
- 不碰畫面，也不記「看過沒有」。
- `Transcript` 記這一關說過的話（對白與頭上的浮字），給玩家從選單回看。換到別關就清掉，不存檔；由 `Game.heard()` 寫入。

測試：`tests/dialogue.test.ts`。

## 還沒做的

- 對話選項不在這裡：它是關卡的一個步驟，見 `content/acts` 的 `choose`。
- **旁白動作、畫面操作**（A7、A8）：每一格的種類變多時，由這裡回報「現在這一格是什麼」。

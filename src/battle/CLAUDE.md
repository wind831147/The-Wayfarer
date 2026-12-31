# battle：戰鬥規則

**負責**：回合怎麼算、平衡數值、自動打法、把一回合的結果排成時間軸給畫面播。
**不負責**：畫面與按鈕（`ui`、`app/field.ts`）、打完的獎勵與去處（`app/session.ts`）、敵人與招式的資料（`characters`、`skills`）。

| 檔案 | 內容 |
|---|---|
| `types.ts` | `Command`、`BattleEvent`、`Fighter`、`HeroState` |
| `balance.ts` | `BALANCE`：所有平衡用的數字 |
| `battle.ts` | `Battle`：規則。`act(指令)` 走完一回合，回傳依序發生的事 |
| `battle-scene.ts` | `BattleScene`：把那些事攤成時間軸（何時衝刺、扣血、輪到玩家），以及姿勢與提示文字 |
| `auto-play.ts` | `readTheEnemy`：自動行走時的打法，也是平衡測試裡「看懂預告的玩家」 |

可以引用：`characters`、`items`、`skills`。敵人預告的型別 `Intent` 放在 `characters`，因為頭目的招式表要用到。

## 常見工作

- **調難度**：先改敵人數值（`characters`）；要動整體感覺才改 `BALANCE`。
- **加一種預告**：`characters/types.ts` 的 `Intent`；一般敵人也要會用，就在 `CharacterDef.ai` 加機率 → `battle.ts` 的 `chooseNext`（一般敵人怎麼選到它，漏了就只有頭目的招式表用得到）、`enemyAct` 與被攻擊時的反應 → `battle-scene.ts` 的 `message` 與 `pose` → `ui/hud.ts` 的 `INTENTS` → `auto-play.ts` 的應對 → 補規則測試。
- **加一種招式效果**：`skills` 的 `SkillDef.effect` → `Battle.useSkill`；需要新的演出，就在 `BattleEvent` 加一種 `kind`，型別檢查會指出 `TIMING` 要補。
- 設計原則與平衡標準：`character-design` 的 [battle-and-growth.md](../../.claude/skills/character-design/references/battle-and-growth.md)。

## 不能破壞的規則

- 亂數一律用傳入的 `rng`，測試才能重現。
- 不能用的指令，`act()` 回傳空陣列，而且不耗回合。
- `Battle` 會先算完整個回合；畫面要慢慢跟上，所以**顯示用的血量、氣、預告讀 `BattleScene` 的 `shown`、`qi`、`intent`**，不要讀 `Battle` 的。
- `Battle.result` 一分勝負就有值，`BattleScene.finished` 要等演完才是 `true`；結算看後者。
- `HeroState.bag` 就是玩家真正的背包，用掉道具會直接扣。
- 自動打法不用玩家的道具。

## 測試

`tests/battle.test.ts`（規則、一般敵人的平衡、演出與規則一致）、`tests/boss.test.ts`（頭目招式與平衡）。平衡測試是機器模擬很多場；不合格時調敵人，不要放寬標準。

## 還沒做的

以 [06-battles.md](../../docs/story-drafts/ch1-production/06-battles.md) 與 [09-systems.md](../../docs/story-drafts/ch1-production/09-systems.md) 為準：

- **只給動作描述**（A11）：描述文字寫在 `characters`，`BattleScene.message` 改讀它；每回合多一句結果，放進 `BattleEvent` 或由時間軸組成。
- **只出現指定的指令**（A11）：`HeroState` 加允許的指令，`Battle.commands` 照它列。
- **第幾回合變招、喊停、喊話、重擊減半**（A14）：寫成敵人的資料，規則在 `Battle`。變招那一回合對手不出手，現在的頭目已經是這樣。
- **起始體力與氣、回合上限、中途插入對白**（B7）：開戰參數從 `Battle` 的建構子進來；插入對白由 `app` 接。
- **原地對打、不切戰鬥鏡頭**（A13）：規則不變，是 `app/field.ts` 的擺法。

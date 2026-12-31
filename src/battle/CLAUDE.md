# battle：戰鬥規則

**負責**：回合怎麼算、平衡數值、自動打法、把一回合的結果排成時間軸給畫面播。
**不負責**：畫面與按鈕（`ui`、`app/field.ts`）、打完的獎勵與去處（`app/session.ts`）、敵人與招式的資料（`characters`、`skills`）。

| 檔案 | 內容 |
|---|---|
| `types.ts` | `Command`、`BattleEvent`、`Fighter`、`HeroState` |
| `balance.ts` | `BALANCE`：所有平衡用的數字 |
| `battle.ts` | `Battle`：規則。`act(指令)` 走完一回合，回傳依序發生的事 |
| `bout.ts` | `BoutTalk`：比武時每一回合的一句結果，與對手的喊話 |
| `battle-scene.ts` | `BattleScene`：把那些事攤成時間軸（何時衝刺、扣血、輪到玩家），以及姿勢與提示文字 |
| `auto-play.ts` | `readTheEnemy`：自動行走時的打法，也是平衡測試裡「看懂預告的玩家」 |

可以引用：`characters`、`items`、`skills`。敵人預告的型別 `Intent` 放在 `characters`，因為頭目的招式表要用到。

## 常見工作

- **調難度**：先改敵人數值（`characters`）；要動整體感覺才改 `BALANCE`。
- **加一種預告**：`characters/types.ts` 的 `Intent`；一般敵人也要會用，就在 `CharacterDef.ai` 加機率 → `battle.ts` 的 `chooseNext`（一般敵人怎麼選到它，漏了就只有頭目的招式表用得到）、`enemyAct` 與被攻擊時的反應 → `battle-scene.ts` 的 `message` 與 `pose` → `ui/hud.ts` 的 `INTENTS` → `auto-play.ts` 的應對 → 補規則測試。
- **加一種招式效果**：`skills` 的 `SkillDef.effect` → `Battle.useSkill`；需要新的演出，就在 `BattleEvent` 加一種 `kind`，型別檢查會指出 `TIMING` 要補。
- 設計原則與平衡標準：`character-design` 的 [battle-and-growth.md](../../.claude/skills/character-design/references/battle-and-growth.md)。

## 比武（只給動作描述的戰鬥）

對手的 `CharacterDef` 有 `bout` 就是比武：只有攻擊、防禦與會的招式，主角先手，沒有看破、道具、逃跑。數字、描述、喊話全部寫在 `characters`，這裡只有規則。

- 出招用 `phases`，`round` 是「打到第幾回合也會變招」。變招那一回合他不出手，畫面寫 `line`。
- **看動作才划算**：沒接住重擊，自己那一下也沒打到；接住了，他下一回合的 `Intent` 變成 `open`（站不穩），不出手，挨打乘 `openPower`，然後從招式表開頭再來。`open` 由規則產生，不寫進招式表。
- 分出勝負的那一下寫 `won`、`lost`，不寫那個動作的結果句。
- 畫面讀 `BattleScene.tell`：輪到玩家時是對手的動作，打完是這一回合的結果。結果至少停 1.4 秒，那是玩家學會的地方。
- 對手的動作靠 `Pose.stance`（往後拉、壓過來、擋、站不穩）與站的位置（`FOOTING`）表現，不靠變大變小。
- **同一個對手的另一場**：在 [characters](../characters/CLAUDE.md) 的 `MATCHES` 加一筆（兩個人的能力、招式、開場體力與氣、出招、說的話），關卡的 `duel` 寫 `match`。`matchBattle` 開打。
- `limit` 到了就停：`judged` 是比剩下的體力比例，不寫是算對手贏。這時 `end` 帶 `called`，沒有人倒下。
- 加一個對手：照 [characters](../characters/CLAUDE.md) 裡的 `FIRST_BOUT` 寫一份 → 用很多場模擬對照規格的試算，照 `tests/bout.test.ts`。

## 仙劍式的打法（長大以後的每一場比武）

參考仙劍一的打鬥過程，排版照手機：指令只留攻擊、防禦、招式，招式另開一頁；出招先寫招名再打；不寫動作與結果的字，一來一往不停頓。永遠是主角一個人打，沒有同伴。八歲那一場是教學，留著文字提示。

- `BattleScene.grand`：`BoutDef.wordless` 打開（`characters` 的 `WORDLESS`）。只會一招時直接放那顆鈕，兩招以上才有「招式」頁。
- `snapAt`：主角體力低於這個比例時兵器斷一次（`snap` 事件、`onSnap`）；整場都沒低過，結束時也會斷，後面的劇情才接得上。
- `onMove` 是寫招名的那一刻，`onStrike` 是打中的那一刻，`naming` 時鏡頭推近。
- 沒有文字提示，所以**不看姿勢也要多半打得贏**，看懂了只是剩的體力多很多。靠 `BoutDef` 的 `counterPower`、`trades`、`heavyPower` 調輕看錯的代價；標準寫在 `tests/matches.test.ts`。
- 姿勢是唯一的線索，右邊不能疊按鍵：對手往後拉時會退到那裡。
- 節奏在 `QUICK`。
- 打中會整個停住一下（`STOP`、`BIG_STOP`），時間軸不走，畫面照畫。
- 墨痕、招名在 `ui/ink.ts`，疊在 3D 上面，只用 CSS 動位移與透明度；不要改成 3D 特效或加光源，手機會發燙、會停頓。
- 加攻擊類招式要模擬「一直按這一招」：沉手第一版那樣打有近八成勝率，看動作就沒有意義了。

## 不能破壞的規則

- 亂數一律用傳入的 `rng`，測試才能重現。
- 不能用的指令，`act()` 回傳空陣列，而且不耗回合。
- `Battle` 會先算完整個回合；畫面要慢慢跟上，所以**顯示用的血量、氣、預告讀 `BattleScene` 的 `shown`、`qi`、`intent`**，不要讀 `Battle` 的。
- `Battle.result` 一分勝負就有值，`BattleScene.finished` 要等演完才是 `true`；結算看後者。
- `HeroState.bag` 就是玩家真正的背包，用掉道具會直接扣。
- 自動打法不用玩家的道具。

## 測試

`tests/battle.test.ts`（規則、一般敵人的平衡、演出與規則一致）、`tests/boss.test.ts`（頭目招式與平衡）、`tests/bout.test.ts`（比武的規則、平衡、每一回合看到的字與喊話）。平衡測試是機器模擬很多場；不合格時調敵人，不要放寬標準。

## 還沒做的

以 [06-battles.md](../../docs/story-drafts/ch1-production/06-battles.md) 與 [09-systems.md](../../docs/story-drafts/ch1-production/09-systems.md) 為準：

- **戰鬥中途換文字與圖**（B8）。中途插入對白不必另做：分成兩場 `duel`，前一場用 `limit` 停下，中間放對白。
- 1-2 的原地對練不用這個模組，在 [content/acts](../content/acts/CLAUDE.md)。

# items：裝備、道具、背包

**負責**：裝備與消耗道具的資料、背包、換裝比較、掉落判定，以及全遊戲共用的能力值型別 `Stats`。
**不負責**：戰鬥中用道具的結算（`battle`）、背包畫面（`ui/menu.ts`）、圖示（`render/icons.ts`）。

| 檔案 | 內容 |
|---|---|
| `types.ts` | `Stats`、`EquipSlot`、`EquipmentDef`、`Drop` |
| `equipment.ts` | 裝備資料，加在 `LIST` |
| `items.ts` | 消耗道具資料與 `ItemDef` |
| `inventory.ts` | `Inventory`（擁有、穿著、消耗品）、`rollDrops`、`lootName` |

不引用任何模組。`Stats` 放在這裡是因為裝備與角色都要用，而 `characters` 本來就依賴這裡。

## 常見工作

- **加裝備**：`LIST` 加一筆 → 寫進某個敵人的 `drops`（在 `characters`）。數值預算、命名、描述寫法見 `equipment-design` 的 [SKILL.md](../../.claude/skills/equipment-design/SKILL.md)。
- **加道具**：`ITEMS` 加一筆 → 安排掉落。`heal` 平時與戰鬥都能用，`qi` 只能在戰鬥中用。
- **加新的道具效果**：`ItemDef.effect` 加一種 → `battle` 的 `can`、`useItem` → 平時也能用的話，再改 `characters` 的 `Progress.canUse`、`useItem` → `render/icons.ts` 的 `SHAPES` 加圖示 → `ui/menu.ts` 的 `itemEntry` 補「為什麼現在不能用」。最後這一步型別檢查不會提醒，漏了會顯示成「體力已經全滿」。
- 圖示自動畫，用 `tint` 上色：裝備依部位、消耗道具依效果（`heal` 是瓶子、`qi` 是茶杯）。要不同的樣子，得在 `render/icons.ts` 加形狀。

## 不能破壞的規則

- 同一件裝備只持有一件，已持有的不再掉落。
- `gear`、`equipped`、`bag` 都是可以直接存檔的單純資料。
- 每件裝備與道具都要有取得來源，測試會檢查。
- `id` 寫在玩家存檔裡，公開後改名或刪除，玩家會失去那一件。

## 測試

`tests/inventory.test.ts`（預算、掉落、換裝、使用道具、全裝備後的平衡）、`tests/content.test.ts`。

## 還沒做的

- **劇情道具與證物**（竹哨、信、帳本，見 [07-flags-items.md](../../docs/story-drafts/ch1-production/07-flags-items.md)）：不能使用也不會掉落，和消耗道具分開一份資料；由劇情給予，經 `app` 的 `Session` 放進背包。
- 商店、寶箱、強化：沒有計畫。

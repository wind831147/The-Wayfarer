# 四季旅人（暫名）

HD-2D 風格網頁遊戲。目前進度：四張季節地圖，色塊可以走完全程；春天有可對話的 NPC（對白為暫定）與回合制戰鬥；第一章可從頭玩到頭目戰。

```bash
npm install
npm run dev
```

操作：WASD／方向鍵移動、Shift 奔跑、E 與人對話、點擊地面或人物前往、P 自動走完全程、1～4 切換章節。I 開啟背包、Esc 開啟選單；戰鬥中以方向鍵選指令、E 確認。

進度會自動存在瀏覽器。開發網址參數：`?map=spring|summer|autumn|winter`、`&auto=1`；帶 `?map=` 時跳過標題，不讀寫存檔。

| 指令 | 用途 |
|---|---|
| `npm run check` | 型別檢查 + 測試 |
| `npm run map:preview -- winter` | 在終端機預覽地圖 |
| `npm run build` | 輸出正式版到 `dist/` |

- [架構、模組與開發規則](CLAUDE.md)（每個模組資料夾裡另有一份）
- [技術選型](docs/tech-stack.md)
- [補充清單與路線圖](docs/roadmap.md)
- Skill 在 `.claude/skills/`：`hd2d-art-style`、`map-design`、`character-design`、`equipment-design`、`story-design`

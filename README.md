# 不還客

單人武俠劇情遊戲，HD-2D 風格的網頁遊戲。目前可以玩第一章「霧嶺村」開頭：八歲那一天，約六分鐘。人物還是色塊，正式的圖之後換上。

**直接玩**：<https://wind831147.github.io/The-Wayfarer/>（建議用電腦的瀏覽器）

| 操作 | 按鍵 |
|---|---|
| 走路 | WASD、方向鍵，或按住滑鼠 |
| 跑步 | 按住 Shift（畫面右下角有提示時） |
| 對話、確認 | E、Enter，或點滑鼠 |
| 選單 | Esc |

進度自動存在瀏覽器裡，換電腦或換瀏覽器不會跟著走。

## 在自己的電腦執行

需要 [Node.js](https://nodejs.org/) 24。

```bash
git clone https://github.com/wind831147/The-Wayfarer.git
cd The-Wayfarer
npm ci
npm run dev
```

打開它顯示的網址就能玩。

| 指令 | 用途 |
|---|---|
| `npm run check` | 型別檢查＋測試 |
| `npm run build` | 輸出正式版到 `dist/` |
| `npm run map:preview -- spring` | 在終端機預覽地圖 |

推到 `main` 會自動檢查、建置，並更新上面的網頁（`.github/workflows/pages.yml`）。

## 文件

**`docs/story-drafts/` 有完整劇情，會破梗。**

- [架構、模組與開發規則](CLAUDE.md)（每個模組資料夾裡另有一份）
- [路線圖](docs/roadmap.md)
- [技術選型](docs/tech-stack.md)

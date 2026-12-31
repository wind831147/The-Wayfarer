# render：3D 畫面

**負責**：把地圖與人物畫出來。貼圖全部由程式產生，沒有圖檔。
**不負責**：何時換場景、鏡頭看誰（`app/field.ts`）；文字與按鈕（`ui`）。

| 檔案 | 內容 |
|---|---|
| `stage.ts` | `Stage`：渲染器、鏡頭 `SHOTS`、後製（泛光、移軸模糊、調色）、畫質 |
| `world-view.ts` | `WorldView`：一張地圖的全部 3D 內容；光、霧、景點標記、出口光柱 |
| `theme.ts` | `THEMES`：四季的顏色、光、粒子、調色 |
| `terrain.ts`、`textures.ts` | 地面與崖壁、地面圖磚 |
| `sprites.ts` | 植物與石頭的像素立牌 `SPRITES` |
| `structures.ts` | 房子等 3D 模型 `STRUCTURES` |
| `act-view.ts` | `ActView`：照關卡走時多畫的東西：鋪在地上的燈籠光圈、可以做事的光點 |
| `character-view.ts`、`figures.ts` | `CharacterView`：人物，目前是積木人；有造型資料（`FIGURES`）的會動手腳、拿竹竿、提燈籠，其餘是一個方塊。換成圖只要改這兩個檔 |
| `icons.ts` | `iconFor`：裝備與道具圖示 |
| `particles.ts`、`pixel.ts` | 飄落物、像素畫布與密度 `PPU` |

可以引用：`characters`、`content/maps`、`core`、`items`。對外只有 `Stage`、`WorldView`、`ActView`、`CharacterView`、`iconFor`。

## 常見工作

- **加立牌或建物**：先在 `content/maps` 登記 `PropKind`，再加進 `SPRITES`（圖的底邊是地面）或 `STRUCTURES`（原點在西北角）。兩邊都漏掉時型別檢查抓不到，開地圖才會出錯。
- **加燈**：`kit.lamps.push()`，不要自己建 `PointLight`。**會動的東西**：`kit.tickers.push()`。
- **換色調**：`theme.ts`。**改鏡頭**：`stage.ts` 的 `SHOTS`。
- 該畫成什麼樣子、搬進武俠畫面的順序與要一起改的數值：`hd2d-art-style` 的 [port.md](../../.claude/skills/hd2d-art-style/references/port.md)。
- 改完用眼睛看：`npm run dev` 後開 `/?map=spring&auto=1`，高、低畫質與手機直式各看一次。

## 不能破壞的規則

- 1 格＝24 像素（`PPU`），要更大就重畫，不放大。
- 全場同時最多 6 盞點光源，數量固定；變動會重新編譯材質而卡頓。
- 換地圖時 `WorldView.dispose()` 要釋放自己建立的幾何、材質與貼圖。
- 圖案變化用 `hash2` 依座標決定，不用 `Math.random`，否則每次重畫都不一樣。
- `pixel.ts` 與 `core/random.ts` 也被 `docs/art-samples/` 的樣張產生器使用，改了樣張會跟著變。

## 測試

沒有自動測試（需要瀏覽器）。能抽成規則的東西不要放在這裡。

## 還沒做的

- **城鎮色調取代四季**：`THEMES` 現在一個 `season` 決定所有東西。拆成「哪座鎮」（建物、植物、地面、地標）與「什麼色調」（時刻、情緒）；`world-view.ts` 與 `textures.ts` 裡直接判斷冬天的幾處一起改。
- **指定鏡頭**（A15）：`SHOTS` 加低角度，`Stage.follow` 允許固定看著一格、拉遠；由 `app/field.ts` 呼叫。16 度探索鏡頭已定案，要和霧、陰影範圍、鏡頭最遠距離一起改。
- **不被霧蓋住的燈與窗**（A15）、天空與遠山。
- **角色圖、墨痕招式**：規格在 `hd2d-art-style`。

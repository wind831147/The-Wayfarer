# render：3D 畫面

**負責**：把地圖與人物畫出來。場景的貼圖由程式產生；人物與劇情小物是 `public/` 裡的像素圖。
**不負責**：何時換場景、鏡頭看誰（`app/field.ts`）；文字、按鈕與對話時的半身像（`ui`）。

| 檔案 | 內容 |
|---|---|
| `stage.ts` | `Stage`：渲染器、鏡頭（四季 `SEASON`、城鎮 `TOWN` 各一套；劇情指定用 `direct()`）、後製（泛光、移軸模糊、調色）、畫質 |
| `room.ts` | `makeRoom`：面板蓋住一部分畫面時，畫面要往上或往下挪多少 |
| `world-view.ts` | `WorldView`：一張地圖的全部 3D 內容；光、霧、景點標記、出口光柱 |
| `theme.ts`、`tones.ts` | `THEMES`：四季的顏色、光、粒子、調色。`themeFor`：城鎮依時刻（`Tone`）換光、霧、調色，草木房屋的顏色不變 |
| `backdrop.ts` | 天空與水墨遠山，只有放低的鏡頭看得到 |
| `town/paint.ts` | 霧嶺村的色階 `W` 與像素圖：葉叢、竹葉、茶、草、牆面、瓦、碑、樹皮 |
| `town/build.ts` | 一張圖共用的材質 `createMats`、立牌合批 `Cards`、瓦頂、平房、竹叢、樟樹、`fuse`（同材質合併） |
| `town/scenery.ts` | 照 `MapRecipe.builds` 把房屋、草木、擺設擺出來；窗燈、地圖外圍的竹林、草葉 |
| `town/see-through.ts` | `SeeThrough`：近處的房子整棟變淡、竹葉在主角周圍讓開。新的高擺設要加進 `town/scenery.ts` 的 `TALL` |
| `town/things.ts` | 劇情小物：茶杯、硯盒、竹竿、竹枝…，`kind` 對應 `content/story` 的 `things` |
| `terrain.ts`、`textures.ts` | 地面與崖壁、地面圖磚 |
| `sprites.ts` | 植物與石頭的像素立牌 `SPRITES` |
| `structures.ts` | 房子等 3D 模型 `STRUCTURES` |
| `act-view.ts` | `ActView`：照關卡走時多畫的東西：鋪在地上的燈籠光圈、可以做事的光點、小物的顯示與隱藏、晃動的竹竿 |
| `pour-view.ts` | `PourView`：倒茶的壺、茶水與熱氣 |
| `body.ts` | `CharacterView`：場上的一個人能做什麼（姿勢、朝向、提燈、受擊），畫法不管 |
| `character-view.ts` | `characterView()`：場上的一個人。有圖的是 `Person`，沒有的（四季的角色）是一個方塊 |
| `person.ts` | `Person`：像素立牌的人。`PEOPLE` 登記誰用哪幾張圖集，`BOUT` 是比武的樣子對應哪個動作；朝向、走路、挨打、提燈籠、被擋住時的剪影 |
| `atlas.ts` | 載入 `public/characters/` 的圖集與單張像素圖 |
| `icons.ts` | `iconFor`：裝備與道具圖示 |
| `particles.ts`、`pixel.ts` | 飄落物、像素畫布與密度 `PPU` |

可以引用：`characters`、`content/maps`、`core`、`items`。對外只有 `Stage`、`WorldView`、`ActView`、`characterView`、`iconFor`。

## 常見工作

- **加立牌或建物**：先在 `content/maps` 登記 `PropKind`，再加進 `SPRITES`（圖的底邊是地面）或 `STRUCTURES`（原點在西北角）。兩邊都漏掉時型別檢查抓不到，開地圖才會出錯。
- **加燈**：`kit.lamps.push()`，不要自己建 `PointLight`。**會動的東西**：`kit.tickers.push()`。
- **加一個人的圖**：定案的圖集在 `docs/art-samples/people/anim/<id>/`，複製到 `public/characters/<id>/`，再登記到 `PEOPLE`。`public/` 會公開，只搬玩家已經玩得到的人；圖集格式看 `docs/art-samples/README.md`。母親的燈籠拆成單獨一張 `lantern.png`，才舉得高、晃得動，手的位置在 JSON 的 `lamp`。
- **換色調**：四季在 `theme.ts`，城鎮在 `tones.ts` 的 `TONES`。**改鏡頭**：`stage.ts` 的 `SEASON`、`TOWN`。
- **加城鎮的建物或擺設**：`content/maps` 的 `BuildKind` 加種類 → `town/scenery.ts` 的 `FURNITURE` 畫出來（原點在西北角）。**加劇情小物**：`town/things.ts` 的 `KINDS`（原點在格子中央）；漏了就什麼都不畫，不會報錯。有圖的先把圖放進 `public/props/`，登記到 `town/build.ts` 的 `PROPS`，用 `propCard` 立起來；同一張圖裡還沒演到的樣子要先裁掉。
- 該畫成什麼樣子、搬進武俠畫面的順序與要一起改的數值：`hd2d-art-style` 的 [port.md](../../.claude/skills/hd2d-art-style/references/port.md)。
- 改完用眼睛看：`npm run dev` 後開 `/?map=spring&auto=1` 與 `/?act=c1-01`（任一關的 id），高、低畫質與手機橫式（844×390）各看一次。

## 不能破壞的規則

- **主角要看得到**：擋住他或佔掉畫面一成多的房子會變淡；有對話框或比武面板時用 `Stage.keepWithin`，鏡頭往上或往下讓，兩個人整個露在面板讓出來的那一段。
- 畫質與大小改了都等下次繪製前才換（`Stage.stale`）；在事件裡直接換會清掉畫布，轉動手機時閃一下黑。手機的像素倍率另外一組（`PHONE_RATIO`）。
- 鏡頭的遠近照 16:9 擺。手機更寬，左右看得到的和電腦一樣多、拉近一點（`CLOSEST`）；直的平板與縮窄的視窗，劇情指定的鏡頭自動退遠（`AT_LEAST`）。不要替某個尺寸另寫鏡頭。
- 1 格＝24 像素（`PPU`），要更大就重畫，不放大。
- 全場同時最多 6 盞點光源，數量固定；變動會重新編譯材質而卡頓。
- 燈籠佔其中一盞，城鎮的窗燈最多五盞。燈籠照到的圈（`ActView`）只鋪在同一層地面，否則會沿崖壁拉出尖角。
- 窗燈平常跟著霧淡掉，霧往後推時不吃霧（`dimBeacons`）：墳前回頭看見家裡的燈靠這個。
- 人自己發的光看時刻：白天 0.1、夜裡 0.62（`theme.ts` 的 `people`），夜裡太低會糊進背景，太高會像貼紙。
- 主角的剪影靠模板緩衝，`Stage` 的畫布要開 `stencilBuffer`，不然會疊在自己的燈籠上。
- 小物的材質是整張地圖共用的，換關時只釋放幾何。
- 換地圖時 `WorldView.dispose()` 要釋放自己建立的幾何、材質與貼圖。
- 圖案變化用 `hash2` 依座標決定，不用 `Math.random`，否則每次重畫都不一樣。
- `pixel.ts` 與 `core/random.ts` 也被 `docs/art-samples/` 的樣張產生器使用，改了樣張會跟著變。

## 測試

畫面沒有自動測試（需要瀏覽器），能抽成規則的東西不要放在這裡。`tests/pictures.test.ts` 檢查 `public/` 的圖：用到的都在、格子沒有超出圖、沒有多放玩家還看不到的人與東西。

## 還沒做的

- **第二座鎮**：`WorldView.town` 現在只認得霧嶺村；`WULING` 換成一鎮一份，`town/` 裡共用的（瓦頂、平房）與霧嶺村專屬的（竹、茶、樟）分開。
- 天快黑、雨天等其他時刻：`content/maps` 的 `Tone` 加一種，再補 `TONES`。
- **墨痕招式**：規格在 `hd2d-art-style`。

## 手機不發燙、不停住

手機最耗電的是把整張畫面搬進搬出記憶體，不是計算。電腦和手機因此走不同的後製，看起來要一樣：

- **手機走 `phone-pipeline.ts`**：只有畫 3D 那一次用多重取樣（一格只還原一次），之後合成兩道，最後一道直接畫到螢幕。加新的後製效果時併進這兩道，不要多開一道；調色和電腦共用 `stage.ts` 的 `GRADE_BODY`。
- **影子平常不重畫**：鏡頭走遠或隔 `PHONE_SHADOW_EVERY` 格才畫一次，所以會動的人在手機上沒有投影，只有腳下那一塊。
- **一秒畫幾格看 `Game.pace`**：手機走路與比武 30、標題與對話 20、選單開著 4；電腦走路不限制，標題與對話 30，選單開著 4。
- **玩到一半不能讓著色程式重編**：開關影子、增減光源、改取樣數都會重編所有材質，手機會停住好幾秒。手機降畫質只能動解析度與泛光。

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { describe, expect, it } from 'vitest'

/** 模組 → 可以引用的模組。要改這張表之前，先讀根目錄 CLAUDE.md 的「模組」。 */
const MAY_USE: Record<string, string[]> = {
  core: [],
  skills: [],
  items: [],
  characters: ['items'],
  battle: ['characters', 'items', 'skills'],
  'content/maps': ['core'],
  'content/acts': ['content/maps'],
  'content/story': ['content/acts', 'content/maps'],
  'content/dialogue': ['content/acts'],
  save: ['characters', 'content/acts', 'content/maps', 'content/story', 'core', 'items'],
  pwa: [],
  render: ['characters', 'content/maps', 'core', 'items'],
  ui: ['battle', 'characters', 'content/dialogue', 'content/acts', 'content/story', 'core', 'items', 'render', 'save'],
  app: ['battle', 'characters', 'content/dialogue', 'content/acts', 'content/maps', 'content/story', 'core', 'items', 'pwa', 'render', 'save', 'skills', 'ui'],
}
/** 可以碰瀏覽器的地方；其餘都要能在 Node 直接測試。 */
const BROWSER_OK = /^(core|pwa|render|ui)\/|^app\/main\.ts$/
const BROWSER = /\b(document|window|globalThis|navigator|localStorage|sessionStorage|indexedDB|(?:request|cancel)AnimationFrame|matchMedia|getComputedStyle|(?:add|remove)EventListener|(?:HTML|SVG)\w*Element|Canvas\w+)\b|\bnew (Image|Audio|AudioContext|ResizeObserver)\b/g
const SRC = resolve(import.meta.dirname, '../src')

/** 檔案路徑（從 src/ 算起）→ 內容。 */
type Sources = Record<string, string>
interface Import { file: string; path: string; typeOnly: boolean; target: string | null }

const withoutComments = (code: string) => code.replace(/\/\*[\s\S]*?\*\/|(?<!:)\/\/.*$/gm, '')
const moduleOf = (file: string) => Object.keys(MAY_USE).find((m) => file.startsWith(`${m}/`))
const isMode = (file: string) => /^app\/modes\/(?!mode\.ts)/.test(file)

/** 找出全部引用，單行、多行、單雙引號都算。target 是專案內的檔案，外部套件為 null。 */
function importsOf(sources: Sources): Import[] {
  const names = String.raw`(?:[\w$]+\s*,?\s*)?(?:\*(?:\s+as\s+[\w$]+)?|\{[^}]*\})?`
  const patterns = [
    new RegExp(String.raw`(?:^|;)\s*(?:import|export)\b\s*(type\b(?!\s*from\b))?\s*${names}\s*from\s*['"]([^'"]+)['"]`, 'gm'),
    /(?:^|;)\s*import()\s*['"]([^'"]+)['"]/gm,
    /\bimport()\s*\(\s*['"`]([^'"`]+)['"`]/g,
  ]
  return Object.entries(sources).flatMap(([file, code]) => patterns.flatMap((p) => [...withoutComments(code).matchAll(p)]).map(([, type, path]) => ({
    file, path, typeOnly: !!type,
    target: path.startsWith('.') ? relative(SRC, resolve(SRC, dirname(file), path)).replaceAll('\\', '/') : null,
  })))
}

/** 沿著 next 走，找到第一個繞回自己的圈。 */
function cycle(nodes: string[], next: (node: string) => string[]): string[] {
  const done = new Set<string>()
  const visit = (n: string, path: string[]): string[] => {
    if (path.includes(n)) return [[...path.slice(path.indexOf(n)), n].join(' → ')]
    if (done.has(n)) return []
    for (const m of next(n)) { const found = visit(m, [...path, n]); if (found.length) return found }
    done.add(n)
    return []
  }
  for (const n of nodes) { const found = visit(n, []); if (found.length) return found }
  return []
}

/** 每條規則回傳違規的說明，沒有違規是空陣列。 */
const RULES = {
  每個檔案都屬於某個模組: (s: Sources) => Object.keys(s).filter((f) => !moduleOf(f)),

  只引用允許的模組: (s: Sources) => importsOf(s)
    .filter(({ file, target }) => target && moduleOf(target) !== moduleOf(file) && !MAY_USE[moduleOf(file)!].includes(moduleOf(target) ?? target))
    .map((i) => `${i.file} 不能引用 ${i.target}`),

  // 樣式表不是程式，由開機檔直接載入
  '跨模組只從 index.ts 進出': (s: Sources) => importsOf(s)
    .filter(({ file, target }) => target && moduleOf(target) !== moduleOf(file) && target !== `${moduleOf(target)}/index.ts` && target !== 'ui/style.css')
    .map((i) => `${i.file} 應該改從 ${moduleOf(i.target!)}/index.ts 引用，而不是 ${i.target}`),

  '同模組內直接引用檔案，不繞 index.ts': (s: Sources) => importsOf(s)
    .filter(({ file, target }) => target === `${moduleOf(file)}/index.ts`)
    .map((i) => `${i.file} → ${i.target}`),

  檔案之間沒有循環: (s: Sources) => {
    const all = importsOf(s)
    return cycle(Object.keys(s), (f) => all.filter((i) => i.file === f && i.target?.endsWith('.ts')).map((i) => i.target!))
  },

  // 這樣整個流程才能用空的畫面在 Node 測試，見 tests/support/play.ts
  'app 只有 main.ts 與 field.ts 載入畫面與介面，field.ts 只由 main.ts 載入': (s: Sources) => importsOf(s)
    .filter(({ file, target, typeOnly }) => moduleOf(file) === 'app' && file !== 'app/main.ts' && !typeOnly
      && (target === 'app/field.ts' || (file !== 'app/field.ts' && (!target || ['pwa', 'render', 'ui'].includes(moduleOf(target)!)))))
    .map((i) => `${i.file} 對 ${i.path} 只能用 import type`),

  '場面之間不互相引用，也不引用 Game': (s: Sources) => importsOf(s)
    .filter(({ file, target }) => isMode(file) && target && (isMode(target) || target === 'app/game.ts'))
    .map((i) => `${i.file} 不能引用 ${i.target}，改用 Director`),

  規則與資料不用外部套件: (s: Sources) => importsOf(s)
    .filter(({ file, target }) => !target && !BROWSER_OK.test(file) && moduleOf(file) !== 'app')
    .map((i) => `${i.file} → ${i.path}`),

  '只有 core、pwa、render、ui 與 main.ts 碰瀏覽器': (s: Sources) => Object.entries(s).filter(([file]) => !BROWSER_OK.test(file))
    .flatMap(([file, code]) => [...withoutComments(code).replace(/'[^'\n]*'|"[^"\n]*"/g, "''").matchAll(BROWSER)].map((m) => `${file} 用到 ${m[1] ?? m[2]}`)),
}

const files = (readdirSync(SRC, { recursive: true, encoding: 'utf8' }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => f.replaceAll('\\', '/'))
const SOURCES: Sources = Object.fromEntries(files.map((f) => [f, readFileSync(join(SRC, f), 'utf8')]))

describe('模組規則', () => {
  it.each(Object.entries(RULES))('%s', (_, rule) => {
    expect(rule(SOURCES)).toEqual([])
  })

  it('允許表本身沒有循環', () => {
    expect(cycle(Object.keys(MAY_USE), (m) => MAY_USE[m])).toEqual([])
  })

  it('找得到程式裡的每一行引用', () => {
    // 另一種算法：數 from '…' 的次數。兩邊對不上，代表有寫法沒被認出來
    for (const [file, code] of Object.entries(SOURCES)) {
      const count = [...withoutComments(code).matchAll(/\bfrom\s*['"]|^\s*import\s*['"]|\bimport\s*\(/gm)].length
      expect(importsOf({ [file]: code }).length, file).toBe(count)
    }
  })
})

describe('規則真的擋得住', () => {
  const cases: [name: keyof typeof RULES, file: string, code: string][] = [
    ['每個檔案都屬於某個模組', 'game/new.ts', ''],
    ['只引用允許的模組', 'battle/x.ts', "import { iconFor } from '../render/index.ts'"],
    ['只引用允許的模組', 'battle/x.ts', 'import { iconFor } from "../render/index.ts"'],
    ['只引用允許的模組', 'battle/x.ts', "import {\n  iconFor,\n  Stage,\n} from '../render/index.ts'"],
    ['只引用允許的模組', 'battle/x.ts', "import type {\n  Stage,\n} from '../render/index.ts'"],
    ['只引用允許的模組', 'battle/x.ts', "import * as render from '../render/index.ts'"],
    ['只引用允許的模組', 'battle/x.ts', "export * from '../render/index.ts'"],
    ['只引用允許的模組', 'battle/x.ts', "import '../render/index.ts'"],
    ['只引用允許的模組', 'battle/x.ts', "const r = await import('../render/index.ts')"],
    ['跨模組只從 index.ts 進出', 'battle/x.ts', "import {\n  ITEMS,\n} from '../items/items.ts'"],
    ['同模組內直接引用檔案，不繞 index.ts', 'battle/x.ts', 'import { Battle } from "./index.ts"'],
    ['檔案之間沒有循環', 'battle/balance.ts', "import {\n  Battle,\n} from './battle.ts'"],
    ['app 只有 main.ts 與 field.ts 載入畫面與介面，field.ts 只由 main.ts 載入', 'app/modes/x.ts', "import { type Hud } from '../../ui/index.ts'"],
    ['app 只有 main.ts 與 field.ts 載入畫面與介面，field.ts 只由 main.ts 載入', 'app/modes/x.ts', "import {\n  Vector3,\n} from 'three'"],
    ['app 只有 main.ts 與 field.ts 載入畫面與介面，field.ts 只由 main.ts 載入', 'app/x.ts', "import { Field } from './field.ts'"],
    ['場面之間不互相引用，也不引用 Game', 'app/modes/x.ts', "import { BattleMode } from './battle.ts'"],
    ['場面之間不互相引用，也不引用 Game', 'app/modes/x.ts', "import type { Game } from '../game.ts'"],
    ['規則與資料不用外部套件', 'content/maps/x.ts', 'import * as THREE from "three"'],
    ['只有 core、pwa、render、ui 與 main.ts 碰瀏覽器', 'save/x.ts', "sessionStorage.getItem('a')"],
    ['只有 core、pwa、render、ui 與 main.ts 碰瀏覽器', 'items/x.ts', 'const i = new Image()'],
    ['只有 core、pwa、render、ui 與 main.ts 碰瀏覽器', 'battle/x.ts', "addEventListener('click', () => {})"],
    ['只有 core、pwa、render、ui 與 main.ts 碰瀏覽器', 'app/x.ts', 'document.title = "a"'],
  ]
  it.each(cases)('%s：%s 寫 %j', (name, file, code) => {
    expect(RULES[name]({ ...SOURCES, [file]: code })).not.toEqual([])
  })

  it('註解與文字裡提到的不算', () => {
    const code = "// import { x } from '../render/index.ts'\n/* document */\nconst t = '按下 window 鍵'"
    for (const rule of Object.values(RULES)) expect(rule({ ...SOURCES, 'battle/x.ts': code })).toEqual([])
  })
})

describe('給 AI 的說明', () => {
  const root = resolve(SRC, '..')
  const guides = ['CLAUDE.md', ...Object.keys(MAY_USE).map((m) => `src/${m}/CLAUDE.md`)]

  it.each(guides)('%s 存在，裡面的連結與檔名都對得上', (guide) => {
    const text = readFileSync(join(root, guide), 'utf8')
    const here = dirname(join(root, guide))
    // 公開版不含 docs 與 .claude（scripts/publish.ts），指到那裡的連結在公開版不檢查
    const left = ['docs', '.claude'].map((dir) => join(root, dir)).filter((dir) => !existsSync(dir))
    const missing = (paths: string[], from: string[]) => paths.filter((path) => !from.some((dir) => {
      const target = resolve(dir, path)
      return existsSync(target) || left.some((gone) => target.startsWith(gone + sep))
    }))
    expect(missing([...text.matchAll(/\]\(([^)#]+)/g)].map((m) => m[1]), [here])).toEqual([])
    // 反引號裡的檔名從模組自己、src/ 或專案根目錄算起；單獨的 index.ts 是泛指各模組的入口
    const names = [...text.matchAll(/`([\w./-]+\.(?:ts|css|html|md))`/g)].map((m) => m[1]).filter((name) => name !== 'index.ts')
    expect(missing(names, [here, SRC, root])).toEqual([])
  })

  it('根目錄的說明列出每個模組，以及和允許表一致的引用方向', () => {
    const text = readFileSync(join(root, 'CLAUDE.md'), 'utf8')
    const rows = Object.fromEntries([...text.matchAll(/^\| \[([\w/]+)\]\(src\/[^)]+\) \|[^|]+\| ([^|]+) \|$/gm)].map((m) => [m[1], m[2].split(' ')]))
    const table = Object.fromEntries(Object.entries(MAY_USE).map(([m, uses]) => [m, uses.length === 0 ? ['無'] : m === 'app' ? ['全部'] : uses]))
    expect(rows).toEqual(table)
  })
})

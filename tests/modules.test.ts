import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

/** 模組 → 可以引用的模組。要改這張表之前，先讀根目錄 CLAUDE.md 的「引用方向」。 */
const MAY_USE: Record<string, string[]> = {
  core: [],
  skills: [],
  items: [],
  characters: ['items'],
  battle: ['characters', 'items', 'skills'],
  'content/maps': ['core'],
  'content/story': ['content/maps'],
  'content/dialogue': ['content/story'],
  save: ['characters', 'content/maps', 'content/story', 'core', 'items'],
  render: ['characters', 'content/maps', 'core', 'items'],
  ui: ['battle', 'characters', 'content/dialogue', 'content/story', 'core', 'items', 'render', 'save'],
  app: ['battle', 'characters', 'content/dialogue', 'content/maps', 'content/story', 'core', 'items', 'render', 'save', 'skills', 'ui'],
}
/** 規則與資料：不碰畫面，才能在 Node 直接測試。 */
const PURE = ['battle', 'characters', 'content/maps', 'content/story', 'content/dialogue', 'items', 'save', 'skills']
const SRC = resolve(import.meta.dirname, '../src')

const files = (readdirSync(SRC, { recursive: true, encoding: 'utf8' }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => f.replaceAll('\\', '/'))
const moduleOf = (file: string) => Object.keys(MAY_USE).find((m) => file.startsWith(`${m}/`))
const imports = files.flatMap((file) =>
  [...readFileSync(join(SRC, file), 'utf8').matchAll(/^\s*(?:import|export)\b[^'\n]*?from\s*'([^']+)'|^\s*import\s*'([^']+)'|\bimport\(\s*'([^']+)'/gm)].map((m) => {
    const path = m[1] ?? m[2] ?? m[3]
    return { file, path, typeOnly: /^\s*(?:import|export) type\b/.test(m[0]), target: path.startsWith('.') ? relative(SRC, resolve(SRC, dirname(file), path)).replaceAll('\\', '/') : null }
  }))

describe('模組規則', () => {
  it('每個檔案都屬於某個模組', () => {
    expect(files.filter((f) => !moduleOf(f))).toEqual([])
  })

  it('只引用允許的模組', () => {
    const wrong = imports.filter(({ file, target }) => target && moduleOf(target) !== moduleOf(file) && !MAY_USE[moduleOf(file)!].includes(moduleOf(target) ?? target))
    expect(wrong.map((i) => `${i.file} 不能引用 ${i.target}`)).toEqual([])
  })

  it('跨模組只從 index.ts 進出', () => {
    // 樣式表不是程式，由開機檔直接載入
    const wrong = imports.filter(({ file, target }) => target && moduleOf(target) !== moduleOf(file) && target !== `${moduleOf(target)}/index.ts` && target !== 'ui/style.css')
    expect(wrong.map((i) => `${i.file} 應該改從 ${moduleOf(i.target!)}/index.ts 引用，而不是 ${i.target}`)).toEqual([])
  })

  it('同模組內直接引用檔案，不繞 index.ts', () => {
    const wrong = imports.filter(({ file, target }) => target && target === `${moduleOf(file)}/index.ts`)
    expect(wrong.map((i) => `${i.file} → ${i.target}`)).toEqual([])
  })

  it('允許的方向沒有循環，檔案之間也沒有', () => {
    const cycle = (next: (n: string) => string[], nodes: string[]) => {
      const done = new Set<string>()
      const visit = (n: string, path: string[]): string[] | null => {
        if (path.includes(n)) return [...path.slice(path.indexOf(n)), n]
        if (done.has(n)) return null
        for (const m of next(n)) { const c = visit(m, [...path, n]); if (c) return c }
        done.add(n)
        return null
      }
      for (const n of nodes) { const c = visit(n, []); if (c) return c.join(' → ') }
      return null
    }
    expect(cycle((m) => MAY_USE[m], Object.keys(MAY_USE))).toBeNull()
    expect(cycle((f) => imports.filter((i) => i.file === f && i.target?.endsWith('.ts')).map((i) => i.target!), files)).toBeNull()
  })

  it('app 只有 main.ts 與 field.ts 真的載入畫面與介面，其餘只引用型別', () => {
    // 這樣整個遊戲流程才能用空的畫面在 Node 測試，見 tests/flow.test.ts
    const wrong = imports.filter(({ file, path, target, typeOnly }) =>
      moduleOf(file) === 'app' && !['app/main.ts', 'app/field.ts'].includes(file) && !typeOnly && (!target || ['render', 'ui'].includes(moduleOf(target)!) || path.startsWith('three')))
    expect(wrong.map((i) => `${i.file} 對 ${i.path} 只能用 import type`)).toEqual([])
  })

  it('規則與資料不碰 Three.js、套件與瀏覽器', () => {
    const packages = imports.filter(({ file, target }) => !target && PURE.includes(moduleOf(file)!))
    expect(packages.map((i) => `${i.file} → ${i.path}`)).toEqual([])
    const dom = files.filter((f) => PURE.includes(moduleOf(f)!)).flatMap((f) => {
      const code = readFileSync(join(SRC, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '').replace(/'[^'\n]*'/g, "''")
      return [...code.matchAll(/\b(document|window|navigator|localStorage|requestAnimationFrame|HTML\w*Element)\b/g)].map((m) => `${f} 用到 ${m[1]}`)
    })
    expect(dom).toEqual([])
  })
})

describe('給 AI 的說明', () => {
  const root = resolve(SRC, '..')
  const guides = ['CLAUDE.md', ...Object.keys(MAY_USE).map((m) => `src/${m}/CLAUDE.md`)]

  it.each(guides)('%s 存在，裡面的連結與檔名都對得上', (guide) => {
    const text = readFileSync(join(root, guide), 'utf8')
    const here = dirname(join(root, guide))
    const missing = (paths: string[], from: string[]) => paths.filter((path) => !from.some((dir) => existsSync(resolve(dir, path))))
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

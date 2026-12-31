import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CHAPTERS, KEEPSAKES } from '../src/content/story/index.ts'
import type { Atlas } from '../src/render/atlas.ts'
import { PEOPLE } from '../src/render/person.ts'
import { PROPS, propPath } from '../src/render/town/build.ts'
import { portraitOf } from '../src/ui/portraits.ts'

const PUBLIC = new URL('../public/', import.meta.url)
const ROOT = new URL('characters/', PUBLIC)
/** 資料夾底下的全部檔案，路徑從那個資料夾算起。電腦自己產生的隱藏檔（.DS_Store）不算，它們不進 git。 */
const files = (folder: string) => readdirSync(new URL(folder, PUBLIC), { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && !f.name.startsWith('.')).map((f) => `${f.parentPath}/${f.name}`.split(`public/${folder}`)[1].replace(/^\/+/, '')).sort()
const sheets = Object.entries(PEOPLE).flatMap(([who, kinds]) => Object.entries(kinds).map(([kind, name]) => ({ who, kind, name: name as string })))
/** PNG 的寬高寫在檔頭。 */
const size = (name: string, root = ROOT) => { const png = readFileSync(new URL(`${name}.png`, root)); return [png.readUInt32BE(16), png.readUInt32BE(20)] }

describe('人物的圖集', () => {
  it.each(sheets)('$who 的 $kind：檔案都在，沒有一格超出圖', ({ who, kind, name }) => {
    const atlas = JSON.parse(readFileSync(new URL(`${name}.json`, ROOT), 'utf8')) as Atlas
    const [w, h] = size(name)
    const cols = Object.values(atlas.clips).flatMap((c) => c.cols)
    expect((Math.max(...cols) + 1) * atlas.cell[0]).toBeLessThanOrEqual(w)
    expect((Math.max(...Object.values(atlas.rows)) + 1) * atlas.cell[1]).toBeLessThanOrEqual(h)
    for (const c of Object.values(atlas.clips)) expect(c.ms).toHaveLength(c.cols.length)
    const need = { field: ['stand', 'walk'], lamp: ['stand', 'walk'], battle: ['idle', 'attack', 'hurt', 'down'], busy: who.startsWith('yuPails') ? ['draw', 'pour'] : [who === 'boPick' ? 'pick3' : 'busy'] }[kind]!
    expect(Object.keys(atlas.clips)).toEqual(expect.arrayContaining(need))
  })

  it('照關卡走的人都有圖', () => {
    const cast = CHAPTERS.flatMap((c) => c.acts ?? []).flatMap((a) => [a.hero, ...a.cast]).filter((s) => !s.unseen).map((s) => s.who)
    expect([...new Set(cast)].filter((who) => !PEOPLE[who])).toEqual([])
  })

  // public/ 會公開：還沒出場的人放進來就是洩漏劇情
  it('資料夾裡只有登記過的圖', () => {
    const known = sheets.flatMap(({ name }) => [`${name}.json`, `${name}.png`])
    expect(files('characters/').filter((f) => !known.includes(f))).toEqual(['lantern.png'])
  })
})

describe('小物的圖', () => {
  const root = new URL('props/', PUBLIC)
  const names = Object.keys(PROPS) as (keyof typeof PROPS)[]

  it.each(names)('%s：檔案在，寬高和登記的一樣', (name) => {
    const { cell: [w, h], states } = PROPS[name]
    expect(size(propPath(name), root)).toEqual([w * states, h])
  })

  it('用到的都在，沒用到的不放：public/ 會公開', () => {
    const steps = JSON.stringify(CHAPTERS.flatMap((c) => c.acts ?? []))
    const used = [
      ...names.map(propPath),
      ...Object.values(KEEPSAKES).flatMap(({ icon, picture }) => [`icons/${icon}`, ...(picture ? [`paper/${picture.image}`, ...picture.panels.flatMap((p) => (p.sheet ? [`paper/${p.sheet.image}`] : []))] : [])]),
      ...[...steps.matchAll(/"do":"page","image":"([^"]+)"/g)].map(([, image]) => `paper/${image}`),
      ...[...steps.matchAll(/"sheet":\{"image":"([^"]+)"/g)].map(([, image]) => `paper/${image}`),
      ...[...steps.matchAll(/"match":\{"image":"([^"]+)"/g)].map(([, image]) => `paper/${image}`),
      ...[...steps.matchAll(/"do":"card","image":"([^"]+)"/g)].map(([, image]) => `field/${image}`),
      ...[...readFileSync(new URL('../index.html', PUBLIC), 'utf8').matchAll(/\/props\/([\w/-]+)\.png/g)].map(([, name]) => name),
    ]
    expect(files('props/')).toEqual([...new Set(used)].map((name) => `${name}.png`).sort())
  })
})

describe('半身像', () => {
  const root = new URL('portraits/', PUBLIC)
  /** 關卡裡每一句有人說的話，不管寫在步驟的哪一層。 */
  const spoken: { speaker: string; text: string; face?: string }[] = []
  JSON.parse(JSON.stringify(CHAPTERS.flatMap((c) => c.acts ?? [])), (_, v) => { if (typeof v?.speaker === 'string') spoken.push(v); return v })

  /** 只在人群裡喊一句的村民沒有半身像，對話框只寫名字。 */
  const CROWD = ['ding', 'fang', 'cai', 'xu']

  it('照關卡走時，每句話都有圖，寫了表情的都對得上', () => {
    expect(spoken.length).toBeGreaterThan(30)
    expect(spoken.filter((line) => !CROWD.includes(line.speaker) && !portraitOf(line)?.exact)).toEqual([])
  })

  it('用到的都在，沒用到的不放：public/ 會公開', () => {
    expect(files('portraits/')).toEqual([...new Set(spoken.filter((line) => !CROWD.includes(line.speaker)).map((line) => `${portraitOf(line)!.file}.png`))].sort())
  })

  it('每張一樣大，換人時才不會跳', () => {
    for (const file of files('portraits/')) expect(size(file.replace('.png', ''), root)).toEqual([156, 188])
  })
})

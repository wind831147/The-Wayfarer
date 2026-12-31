import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CHAPTERS } from '../src/content/story/index.ts'
import type { Atlas } from '../src/render/atlas.ts'
import { PEOPLE } from '../src/render/person.ts'

const ROOT = new URL('../public/characters/', import.meta.url)
const sheets = Object.entries(PEOPLE).flatMap(([who, kinds]) => Object.entries(kinds).map(([kind, name]) => ({ who, kind, name: name as string })))
/** PNG 的寬高寫在檔頭。 */
const size = (name: string) => { const png = readFileSync(new URL(`${name}.png`, ROOT)); return [png.readUInt32BE(16), png.readUInt32BE(20)] }

describe('人物的圖集', () => {
  it.each(sheets)('$who 的 $kind：檔案都在，沒有一格超出圖', ({ kind, name }) => {
    const atlas = JSON.parse(readFileSync(new URL(`${name}.json`, ROOT), 'utf8')) as Atlas
    const [w, h] = size(name)
    const cols = Object.values(atlas.clips).flatMap((c) => c.cols)
    expect((Math.max(...cols) + 1) * atlas.cell[0]).toBeLessThanOrEqual(w)
    expect((Math.max(...Object.values(atlas.rows)) + 1) * atlas.cell[1]).toBeLessThanOrEqual(h)
    for (const c of Object.values(atlas.clips)) expect(c.ms).toHaveLength(c.cols.length)
    const need = { field: ['stand', 'walk'], lamp: ['stand', 'walk'], battle: ['idle', 'attack', 'hurt', 'down'], busy: ['busy'] }[kind]!
    expect(Object.keys(atlas.clips)).toEqual(expect.arrayContaining(need))
  })

  it('照關卡走的人都有圖', () => {
    const cast = CHAPTERS.flatMap((c) => c.acts ?? []).flatMap((a) => [a.hero, ...a.cast]).map((s) => s.who)
    expect([...new Set(cast)].filter((who) => !PEOPLE[who])).toEqual([])
  })

  // public/ 會公開：還沒出場的人放進來就是洩漏劇情
  it('資料夾裡只有登記過的圖', () => {
    expect(existsSync(ROOT)).toBe(true)
    const files = readdirSync(ROOT, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => `${f.parentPath}/${f.name}`.split('characters/')[1].replace(/^\/+/, ''))
    const known = sheets.flatMap(({ name }) => [`${name}.json`, `${name}.png`])
    expect(files.filter((f) => !known.includes(f)).sort()).toEqual(['lantern.png'])
  })
})

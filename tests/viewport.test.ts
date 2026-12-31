import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { isPhone, isTurned, toInside } from '../src/core/viewport.ts'

describe('是不是手機', () => {
  it.each([
    ['iPhone SE 直拿', true, 375, 667, true],
    ['iPhone 15 Pro Max 橫拿', true, 932, 430, true],
    ['360×800 的 Android', true, 360, 800, true],
    ['iPad mini', true, 744, 1133, false],
    ['iPad 橫拿', true, 1180, 820, false],
    ['觸控筆電', true, 1366, 768, false],
    ['電腦', false, 1920, 1080, false],
    ['沒有觸控的小螢幕', false, 480, 320, false],
  ])('%s', (_, touch, w, h, phone) => {
    expect(isPhone(touch, w, h)).toBe(phone)
  })

  it('只有手機直著拿才轉', () => {
    expect(isTurned(true, 390, 844)).toBe(true)
    expect(isTurned(true, 844, 390)).toBe(false)
    expect(isTurned(false, 500, 800)).toBe(false)
  })
})

describe('按在容器的哪裡', () => {
  // 直拿 390×844，畫面順時針轉 90 度，容器是 844×390
  it.each([
    ['左上角在實體的右上', { x: 390, y: 0 }, { x: 0, y: 0 }],
    ['右上角在實體的右下', { x: 390, y: 844 }, { x: 844, y: 0 }],
    ['左下角在實體的左上', { x: 0, y: 0 }, { x: 0, y: 390 }],
    ['中間還是中間', { x: 195, y: 422 }, { x: 422, y: 195 }],
  ])('%s', (_, physical, inside) => {
    expect(toInside(physical, true, 390)).toEqual(inside)
  })

  it('沒轉就原封不動', () => {
    expect(toInside({ x: 12, y: 34 }, false, 844)).toEqual({ x: 12, y: 34 })
  })
})

describe('尺寸都問容器', () => {
  const root = new URL('../src/', import.meta.url)
  const css = readFileSync(new URL('ui/style.css', root), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

  it('樣式不用照實體螢幕算的單位與條件，手機轉過來才不會長短邊相反', () => {
    expect(css.match(/[\d.]+(?:[dsl]?v(?:w|h|min|max))\b/g)).toBeNull()
    expect(css.match(/@media[^{]*(?:width|height|orientation)/g)).toBeNull()
    // 只有最外層固定在畫面上，其他的跟著容器轉
    expect([...css.matchAll(/([^{}]+)\{[^{}]*position:\s*fixed/g)].map((m) => m[1].trim())).toEqual(['#viewport'])
  })

  it('從載入前就不准放大：網頁設定與樣式都要擋', () => {
    expect(readFileSync(new URL('../index.html', import.meta.url), 'utf8')).toMatch(/name="viewport" content="[^"]*maximum-scale=1[^"]*"/)
    expect(css).toMatch(/html, body, body \* \{ touch-action: pan-x pan-y; \}/)
    // 唯一放行的時候，是已經被放大、要讓玩家縮回來
    expect([...css.matchAll(/([^{}]+)\{[^{}]*touch-action:\s*auto/g)].map((m) => m[1].replace(/\/\*.*?\*\//s, '').trim())).toEqual(['body.zoomed, body.zoomed *'])
  })

  it('只有 viewport.ts 讀實體畫面的位置與大小', () => {
    const files = (readdirSync(root, { recursive: true, encoding: 'utf8' }) as string[]).filter((f) => f.endsWith('.ts') && !f.endsWith('viewport.ts'))
    const wrong = files.filter((f) => /\b(client[XY]|page[XY]|inner(Width|Height)|documentElement\.client\w+)\b/.test(readFileSync(new URL(f, root), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')))
    expect(wrong).toEqual([])
  })
})

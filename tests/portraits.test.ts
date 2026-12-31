import { describe, expect, it } from 'vitest'
import { portraitOf, portraitScale } from '../src/ui/portraits.ts'

describe('一句話用哪張半身像', () => {
  it('旁白沒有圖', () => {
    expect(portraitOf({ speaker: null })).toBeNull()
  })

  it('沒有圖的人不會借用別人的', () => {
    expect(portraitOf({ speaker: 'nobody', face: '得意' })).toBeNull()
  })

  it('照寫的表情換', () => {
    expect(portraitOf({ speaker: 'yu8', face: '認真' })).toEqual({ file: 'yu8/earnest', exact: true })
  })

  it('沒寫表情就用平常', () => {
    expect(portraitOf({ speaker: 'yu8' })).toEqual({ file: 'yu8/calm', exact: true })
  })

  it('沒有這個表情的圖：用平常，並說明對不上，名字旁才會留下小字', () => {
    expect(portraitOf({ speaker: 'mom', face: '大笑' })).toEqual({ file: 'mom/calm', exact: false })
  })
})

describe('半身像放多大', () => {
  it.each([
    ['電腦', 1280, 720, 1, 2],
    ['大一點的電腦', 1600, 900, 1, 3],
    ['手機', 844, 390, 3, 4 / 3],
    ['小手機', 667, 320, 2, 1],
    ['很窄的視窗', 390, 844, 1, 1],
  ])('%s：%d×%d', (_, width, height, density, scale) => {
    expect(portraitScale(width, height, density)).toBeCloseTo(scale)
  })

  it('不管螢幕多密，圖上一點都是整數個螢幕點', () => {
    for (const density of [1, 1.25, 1.5, 2, 2.625, 3]) {
      for (const [w, h] of [[1280, 720], [844, 390], [667, 320], [1024, 768]]) {
        const dots = portraitScale(w, h, density) * density
        expect(dots).toBeCloseTo(Math.round(dots))
        expect(dots).toBeGreaterThanOrEqual(1)
      }
    }
  })
})

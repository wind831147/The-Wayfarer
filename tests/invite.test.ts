import { describe, expect, it } from 'vitest'
import { type Facts, inviteFor } from '../src/pwa/invite.ts'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)'
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko)'
const AGENTS = {
  iPhoneSafari: `${IPHONE} Version/18.5 Mobile/15E148 Safari/604.1`,
  iPhoneChrome: `${IPHONE} CriOS/140.0.0.0 Mobile/15E148 Safari/604.1`,
  iPad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15',
  iPhoneLine: `${IPHONE} Mobile/15E148 Safari Line/15.8.0`,
  androidLine: `${ANDROID.replace('Pixel 8', 'Pixel 8; wv')} Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36 Line/15.8.0/IAB`,
  iPhoneFacebook: `${IPHONE} Mobile/15E148 [FBAN/FBIOS;FBAV/520.0.0.38.101;FBBV/756351453;FBDV/iPhone14,5]`,
  androidFacebook: `${ANDROID} Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/520.0.0.0;]`,
  messenger: `${IPHONE} Mobile/15E148 [FBAN/MessengerForiOS;FBAV/520.0.0;]`,
  instagram: `${IPHONE} Mobile/15E148 Instagram 390.0.0.28.85 (iPhone14,5; iOS 18_5; zh_TW)`,
  androidChrome: `${ANDROID} Chrome/140.0.0.0 Mobile Safari/537.36`,
  androidFirefox: 'Mozilla/5.0 (Android 15; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0',
  oddWebView: `${ANDROID.replace('Pixel 8', 'Pixel 8; wv')} Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36`,
}
const ask = (name: keyof typeof AGENTS, more: Partial<Facts> = {}) => inviteFor({ agent: AGENTS[name], handheld: true, installed: false, offered: false, ...more })

describe('加到主畫面的提示', () => {
  it.each([
    ['iPhoneSafari', 'iphone'], ['iPhoneChrome', 'iphone'], ['iPad', 'iphone'],
    ['iPhoneLine', 'line'], ['androidLine', 'line'],
    ['iPhoneFacebook', 'meta'], ['androidFacebook', 'meta'], ['messenger', 'meta'], ['instagram', 'meta'],
    ['androidFirefox', 'menu'],
    // 沒說可以裝，多半是已經裝過；認不得的內建瀏覽器也不亂提
    ['androidChrome', 'none'], ['oddWebView', 'none'],
  ] as const)('%s → %s', (name, invite) => { expect(ask(name)).toBe(invite) })

  it('瀏覽器說可以裝，就用它自己的視窗', () => { expect(ask('androidChrome', { offered: true })).toBe('prompt') })

  it('已經裝起來的、電腦上，一律不提', () => {
    for (const name of Object.keys(AGENTS) as (keyof typeof AGENTS)[]) {
      expect(ask(name, { installed: true, offered: true })).toBe('none')
      expect(ask(name, { handheld: false, offered: true })).toBe('none')
    }
  })
})

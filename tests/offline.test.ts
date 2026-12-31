import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { listFiles, makeWorker } from '../scripts/offline.ts'
import { type Files, remove, type Scope, serve } from '../src/pwa/worker.ts'

const HOME = 'https://example.test/game/'
const sum = (text: string) => createHash('sha256').update(text).digest('hex')
const listOf = (site: Record<string, string>): Files => Object.fromEntries(Object.entries(site).map(([path, text]) => [path, sum(text)]))

/** 假的瀏覽器：一份快取、一個伺服器，可以裝好幾版 service worker。 */
function browser(site: Record<string, string>) {
  const boxes = new Map<string, Map<string, string>>()
  const caches = {
    open: async (name: string) => {
      const box = boxes.get(name) ?? boxes.set(name, new Map()).get(name)!
      return {
        match: async (url: string) => (box.has(url) ? new Response(box.get(url)) : undefined),
        put: async (url: string, r: Response) => { box.set(url, await r.text()) },
        keys: async () => [...box.keys()].map((url) => ({ url })),
        delete: async ({ url }: { url: string }) => box.delete(url),
      }
    },
    match: async (url: string, { cacheName }: { cacheName: string }) => { const text = boxes.get(cacheName)?.get(url); return text === undefined ? undefined : new Response(text) },
    delete: async (name: string) => boxes.delete(name),
  } as unknown as CacheStorage
  const server = { site, asked: [] as string[], online: true }
  const windows = [{ url: HOME }]

  const install = (setUp: (scope: Scope) => void) => {
    const listeners = new Map<string, (e: never) => void>()
    const scope = {
      caches, clients: { claim: async () => {}, matchAll: async () => windows },
      registration: { scope: HOME, unregister: vi.fn(async () => true) }, skipWaiting: vi.fn(async () => {}),
      fetch: async (input: string | Request) => {
        const path = (typeof input === 'string' ? input : input.url).slice(HOME.length) || 'index.html'
        server.asked.push(path)
        if (!server.online) throw new TypeError('斷線')
        return new Response(server.site[path] ?? '找不到', { status: path in server.site ? 200 : 404 })
      },
      addEventListener: (kind: string, listen: (e: never) => void) => { listeners.set(kind, listen) },
    } as unknown as Scope
    setUp(scope)
    const fire = async (kind: string, extra: object = {}) => {
      const work: Promise<unknown>[] = []
      listeners.get(kind)!({ ...extra, waitUntil: (p: Promise<unknown>) => work.push(p) } as never)
      await Promise.all(work)
    }
    return {
      scope, fire,
      /** 網頁要一個檔案：給的內容，或 null 代表不插手、照平常走網路。 */
      get: async (url: string, how: { method?: string; mode?: string } = {}) => {
        let answer: Promise<Response> | null = null
        await fire('fetch', { request: { url, method: 'GET', mode: 'no-cors', ...how }, respondWith: (r: Promise<Response>) => { answer = r } })
        return answer && (await (answer as Promise<Response>)).text()
      },
      ask: async (what: string) => {
        const postMessage = vi.fn()
        await fire('message', { data: what, ports: [{ postMessage }] })
        return postMessage.mock.calls[0][0] as boolean
      },
    }
  }
  return { boxes, server, windows, install, add: (files: Files) => install((scope) => serve(scope, files)) }
}

const V1 = { 'index.html': '第一版網頁', 'a.js': '程式一', 'hero.png': '舊的圖' }
const V2 = { 'index.html': '第二版網頁', 'b.js': '程式二', 'hero.png': '新的圖' }

describe('離線版', () => {
  it('全部下載好以後，斷線也打得開；別的網頁、別的方法不插手', async () => {
    const { server, add } = browser(V1)
    const worker = add(listOf(V1))
    await worker.fire('install')
    server.online = false
    expect(await worker.get(HOME, { mode: 'navigate' })).toBe('第一版網頁')
    expect(await worker.get(`${HOME}?act=1`, { mode: 'navigate' })).toBe('第一版網頁')
    expect(await worker.get(`${HOME}hero.png`)).toBe('舊的圖')
    for (const url of ['https://example.test/other/hero.png', `${HOME}share-1.jpg`]) expect(await worker.get(url)).toBeNull()
    expect(await worker.get(HOME, { method: 'POST' })).toBeNull()
  })

  it('下載到一半斷線就不算裝好；已經下載的留著，下次只補沒有的', async () => {
    const { server, add } = browser({ 'index.html': V1['index.html'], 'a.js': V1['a.js'] })
    const worker = add(listOf(V1))
    await expect(worker.fire('install')).rejects.toThrow('hero.png')
    server.site = V1
    server.asked.length = 0
    await worker.fire('install')
    expect(server.asked).toEqual(['hero.png'])
  })

  it('伺服器給的內容和清單對不上（剛發布、還沒換完）就不算裝好', async () => {
    const { add } = browser({ ...V1, 'hero.png': '新的圖' })
    await expect(add(listOf(V1)).fire('install')).rejects.toThrow('hero.png')
  })

  it('新版下載好、還沒換上時，舊版照樣拿到舊的檔案；換上以後才清掉', async () => {
    const { boxes, server, add } = browser(V1)
    const old = add(listOf(V1))
    await old.fire('install')
    await old.fire('activate')
    server.site = V2
    const fresh = add(listOf(V2))
    await fresh.fire('install')
    server.online = false
    expect([await old.get(`${HOME}hero.png`), await old.get(`${HOME}a.js`)]).toEqual(['舊的圖', '程式一'])
    await fresh.fire('activate')
    expect([await fresh.get(HOME), await fresh.get(`${HOME}hero.png`)]).toEqual(['第二版網頁', '新的圖'])
    expect([...boxes.values()][0].size).toBe(3)
  })

  it('新版下載到一半斷線，舊版不受影響', async () => {
    const { server, add } = browser(V1)
    const old = add(listOf(V1))
    await old.fire('install')
    server.site = { 'index.html': V2['index.html'] }
    await expect(add(listOf(V2)).fire('install')).rejects.toThrow()
    server.online = false
    expect(await Promise.all(Object.keys(V1).map((path) => old.get(HOME + path)))).toEqual(Object.values(V1))
  })

  it('只有自己一個視窗時才肯換上新版', async () => {
    const { windows, add } = browser(V1)
    const worker = add(listOf(V1))
    await worker.fire('install')
    windows.push({ url: `${HOME}?dev=1` })
    expect(await worker.ask('switch')).toBe(false)
    expect(worker.scope.skipWaiting).not.toHaveBeenCalled()
    // 同一個網域的別的網頁不算
    windows[1] = { url: 'https://example.test/other/' }
    expect(await worker.ask('switch')).toBe(true)
    expect(worker.scope.skipWaiting).toHaveBeenCalledOnce()
  })

  it('檔案少了會補齊；補不到就說還不能離線', async () => {
    const { boxes, server, add } = browser(V1)
    const worker = add(listOf(V1))
    await worker.fire('install')
    boxes.clear()
    server.online = false
    expect(await worker.ask('ready')).toBe(false)
    server.online = true
    expect(await worker.ask('ready')).toBe(true)
    expect([...boxes.values()][0].size).toBe(3)
  })

  it('網址加 ?sw=off 就自己拆掉，改從網路載入', async () => {
    const { boxes, add } = browser(V1)
    const worker = add(listOf(V1))
    await worker.fire('install')
    expect(await worker.get(`${HOME}?sw=off`, { mode: 'navigate' })).toBeNull()
    expect(boxes.size).toBe(0)
    expect(worker.scope.registration.unregister).toHaveBeenCalled()
    // 拆掉之後，還開著的那一頁照樣拿得到檔案，也不會又開一份空的快取
    expect(await worker.get(`${HOME}hero.png`)).toBe('舊的圖')
    expect(boxes.size).toBe(0)
  })

  it('改發布「拆掉」的那一種：裝上就清乾淨', async () => {
    const { boxes, add, install } = browser(V1)
    await add(listOf(V1)).fire('install')
    const cure = install(remove)
    await cure.fire('install')
    expect(cure.scope.skipWaiting).toHaveBeenCalled()
    await cure.fire('activate')
    expect(boxes.size).toBe(0)
    expect(cure.scope.registration.unregister).toHaveBeenCalled()
  })
})

describe('建置時產生的檔案清單', () => {
  it('每個檔案都有，電腦的隱藏檔、分享預覽圖與 sw.js 不算', () => {
    const dir = mkdtempSync(join(tmpdir(), 'offline-'))
    try {
      mkdirSync(join(dir, 'props/.hidden'), { recursive: true })
      for (const path of ['index.html', 'props/cup.png', '.DS_Store', 'props/.DS_Store', 'props/.hidden/x.png', 'share-1.jpg', 'sw.js']) writeFileSync(join(dir, path), path)
      expect(listFiles(dir)).toEqual(listOf({ 'index.html': 'index.html', 'props/cup.png': 'props/cup.png' }))
    } finally {
      rmSync(dir, { recursive: true })
    }
  })

  it.each([['離線版', { 'index.html': sum('') }, 4], ['拆掉的那一種', null, 2]] as const)('%s：是一段能直接跑的程式', async (_, files, kinds) => {
    const listen = vi.fn()
    new Function('self', await makeWorker(files))({ registration: { scope: HOME }, addEventListener: listen })
    expect(listen).toHaveBeenCalledTimes(kinds)
  })
})

describe('加到主畫面', () => {
  const root = resolve(import.meta.dirname, '..')
  const manifest = JSON.parse(readFileSync(join(root, 'public/manifest.webmanifest'), 'utf8'))

  it('網址都是相對的，網頁放在子路徑也對', () => {
    for (const url of [manifest.start_url, manifest.scope, ...manifest.icons.map((i: { src: string }) => i.src)]) expect(url).toMatch(/^\.\//)
  })

  it('圖示都在，連網頁裡寫的那幾張', () => {
    const page = readFileSync(join(root, 'index.html'), 'utf8')
    const linked = [...page.matchAll(/<link rel="(?:manifest|icon|apple-touch-icon)"[^>]*href="([^"]+)"/g)].map((m) => m[1])
    expect(linked).toHaveLength(3)
    for (const path of [...linked, ...manifest.icons.map((i: { src: string }) => i.src)]) expect(existsSync(join(root, 'public', path)), path).toBe(true)
  })
})

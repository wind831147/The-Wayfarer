// 離線版的 service worker。這個檔不進網頁：建置時去掉型別，接上檔案清單，輸出成 sw.js（scripts/offline.ts）。
// 所以不能引用別的檔，也只能有 serve、remove 兩個公開的函式。

/** 檔案路徑 → 內容的雜湊。 */
export type Files = Record<string, string>

/** service worker 裡用得到的部分。不用 TypeScript 內建的，因為會和網頁的型別撞在一起。 */
interface Lasting { waitUntil(work: Promise<unknown>): void }
interface Fetching extends Lasting { request: Request; respondWith(response: Promise<Response>): void }
interface Asking extends Lasting { data: unknown; ports: readonly MessagePort[] }
export interface Scope {
  caches: CacheStorage
  fetch: typeof fetch
  registration: { scope: string; unregister(): Promise<boolean> }
  clients: { claim(): Promise<void>; matchAll(options: { type: 'window'; includeUncontrolled: boolean }): Promise<readonly { url: string }[]> }
  skipWaiting(): Promise<void>
  addEventListener(kind: 'install' | 'activate', listen: (e: Lasting) => void): void
  addEventListener(kind: 'fetch', listen: (e: Fetching) => void): void
  addEventListener(kind: 'message', listen: (e: Asking) => void): void
}

/** 同一個網域底下還有別的網頁，名稱要帶上自己的位置。 */
const cacheName = (home: string) => `bu-huan-ke ${home}`

/** 內容不會變的離線版：每個檔案用「路徑＋雜湊」存，新舊版各拿各的，不會混在一起。 */
export function serve(scope: Scope, files: Files): void {
  const home = scope.registration.scope
  const list = new Map(Object.entries(files))
  const key = (path: string) => `${home}${path}?${list.get(path)}`
  const open = () => scope.caches.open(cacheName(home))

  const hash = async (body: ArrayBuffer) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', body))].map((b) => b.toString(16).padStart(2, '0')).join('')

  const download = async (path: string) => {
    const cache = await open()
    if (await cache.match(key(path))) return
    const response = await scope.fetch(home + path, { cache: 'no-cache' })
    const body = await response.arrayBuffer()
    // 剛發布時伺服器可能新舊檔案都有；內容不對就算沒下載到，下次再試
    if (!response.ok || await hash(body) !== list.get(path)) throw new Error(`${path} 沒有下載完整`)
    await cache.put(key(path), new Response(body, { headers: { 'content-type': response.headers.get('content-type') ?? '' } }))
  }

  /** 補齊還沒有的檔案。少一個就算失敗，但能下載的都先留著，下次接著下載。 */
  const complete = async () => {
    const left = [...list.keys()]
    const failed: unknown[] = []
    await Promise.all(Array.from({ length: 6 }, async () => {
      for (let path; (path = left.shift());) await download(path).catch((why) => failed.push(why))
    }))
    if (failed.length) throw failed[0]
  }

  const tidy = async () => {
    const cache = await open()
    const keep = new Set([...list.keys()].map(key))
    await Promise.all((await cache.keys()).filter(({ url }) => !keep.has(url)).map((old) => cache.delete(old)))
  }

  const read = async (path: string, request: Request) => {
    const hit = await scope.caches.match(key(path), { cacheName: cacheName(home) }).catch(() => undefined)
    return hit ?? scope.fetch(request)
  }

  scope.addEventListener('install', (e) => e.waitUntil(complete()))
  scope.addEventListener('activate', (e) => e.waitUntil(Promise.all([tidy(), scope.clients.claim()])))

  scope.addEventListener('fetch', (e) => {
    const { request } = e
    if (request.method !== 'GET' || !request.url.startsWith(home)) return
    const { origin, pathname, searchParams } = new URL(request.url)
    // 救命用：網址加 ?sw=off 就拆掉離線版，直接從網路載入
    if (request.mode === 'navigate' && searchParams.get('sw') === 'off') { e.waitUntil(clear(scope)); return }
    const path = (origin + pathname).slice(home.length) || 'index.html'
    if (list.has(path)) e.respondWith(read(path, request))
  })

  scope.addEventListener('message', (e) => {
    const answer = async () => {
      await complete()
      if (e.data !== 'switch') return true
      // 還有別的視窗在玩舊版，現在換會讓它拿到新版的圖
      const windows = await scope.clients.matchAll({ type: 'window', includeUncontrolled: true })
      if (windows.filter(({ url }) => url.startsWith(home)).length > 1) return false
      await scope.skipWaiting()
      return true
    }
    e.waitUntil(answer().catch(() => false).then((ok) => e.ports[0].postMessage(ok)))
  })
}

async function clear(scope: Scope): Promise<void> {
  await scope.caches.delete(cacheName(scope.registration.scope))
  await scope.registration.unregister()
}

/** 離線版出問題時改發布這個：裝上以後把舊的連同檔案一起拆掉，開著的網頁不受影響。 */
export function remove(scope: Scope): void {
  scope.addEventListener('install', (e) => e.waitUntil(scope.skipWaiting()))
  scope.addEventListener('activate', (e) => e.waitUntil(clear(scope)))
}

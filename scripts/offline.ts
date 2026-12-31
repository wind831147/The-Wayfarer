// 建置時產生離線版的 service worker：把輸出資料夾裡的每個檔案和它的雜湊寫成清單，接在 src/pwa/worker.ts 後面。
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import { type Plugin, transformWithOxc } from 'vite'
import type { Files } from '../src/pwa/worker.ts'

const WORKER = resolve(import.meta.dirname, '../src/pwa/worker.ts')
/** 分享連結時的預覽圖，遊戲裡用不到。 */
const SKIP = /^(sw\.js|share-.*)$/

/** 要下載的檔案。電腦自己產生的隱藏檔（.DS_Store）不算。 */
export function listFiles(dir: string): Files {
  return Object.fromEntries(readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => relative(dir, join(f.parentPath, f.name)).split(sep).join('/'))
    .filter((path) => !SKIP.test(path) && !path.split('/').some((part) => part.startsWith('.')))
    .sort()
    .map((path) => [path, createHash('sha256').update(readFileSync(join(dir, path))).digest('hex')]))
}

/** files 是 null 時，產生的是把離線版拆掉的那一種。 */
export async function makeWorker(files: Files | null): Promise<string> {
  const { code } = await transformWithOxc(readFileSync(WORKER, 'utf8'), WORKER, { sourcemap: false })
  const plain = code.replace(/^export (?=(async )?function )/gm, '').replace(/^export \{[^}]*\};?$/gm, '')
  if (/^(import|export)\b/m.test(plain)) throw new Error('worker.ts 不能引用別的檔')
  return `${plain}\n${files ? `serve(self, ${JSON.stringify(files, null, 1)})` : 'remove(self)'}\n`
}

/** 離線版壞掉時，用 OFFLINE=off npm run build 發布一版，玩家下次打開就會自己拆掉。 */
export function offline(): Plugin {
  let out = ''
  return {
    name: 'offline',
    apply: 'build',
    configResolved: ({ root, build }) => { out = resolve(root, build.outDir) },
    writeBundle: {
      order: 'post',
      sequential: true,
      handler: async () => { writeFileSync(join(out, 'sw.js'), await makeWorker(process.env.OFFLINE === 'off' ? null : listFiles(out))) },
    },
  }
}

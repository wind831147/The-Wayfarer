// 產生公開版並推到 GitHub：npm run publish:web（只檢查）、npm run publish:web -- --push（推送）
// 這裡的完整紀錄含有後面的劇情，不公開。公開版每次都從完整紀錄重新產生，只留下 PUBLIC 列出的檔案；
// 同樣的輸入會得到同樣的提交編號，所以平常只會往後加，不需要強制推送。
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const REMOTE = 'git@github.com:wind831147/The-Wayfarer.git'
const REF = 'refs/public/main'
const NAME = 'wind831147'
const EMAIL = '34615504+wind831147@users.noreply.github.com'
/** 只有這些會公開。沒列到的（docs、.claude…）一律留在本機；要加之前先確認裡面沒有後面的劇情。 */
const PUBLIC = [
  'src', 'public', 'tests', 'scripts', '.github', 'index.html', 'package.json', 'package-lock.json',
  'tsconfig.json', 'vite.config.ts', '.gitignore', 'README.md', 'CLAUDE.md',
]
/** 公開版的內容與提交說明都不能出現的東西：信箱、這台電腦的路徑、金鑰。 */
const PRIVATE = /[\w.+-]+@(?!users\.noreply\.github\.com|anthropic\.com|github\.com)[\w-]+(\.[\w-]+)*\.[a-z]{2,}|\/Users\/\w+|\/private\/tmp|gh[pousr]_\w{20,}|PRIVATE KEY-{5}|^\s*Claude-Session:/i

const git = (args: string[], options: { input?: string, env?: Record<string, string> } = {}) =>
  execFileSync('git', args, { encoding: 'utf8', input: options.input, env: { ...process.env, ...options.env }, maxBuffer: 1 << 29 })
const line = (args: string[], options = {}) => git(args, options).trim()

const temp = mkdtempSync(join(tmpdir(), 'publish-'))
const index = { GIT_INDEX_FILE: join(temp, 'index') }

function publicTree(commit: string): string {
  git(['read-tree', '--empty'], { env: index })
  const files = git(['ls-tree', '-r', '-z', commit, '--', ...PUBLIC])
  if (files) git(['update-index', '-z', '--index-info'], { input: files, env: index })
  return line(['write-tree'], { env: index })
}

/** 開發時的對話連結只有自己打得開，不跟著公開。 */
const message = (commit: string) => git(['show', '-s', '--format=%B', commit]).replace(/^Claude-Session:.*\n?/gm, '')

function rebuild(from: string): string {
  const made = new Map<string, string>()
  for (const row of line(['rev-list', '--reverse', '--topo-order', '--parents', from]).split('\n')) {
    const [commit, ...parents] = row.split(' ')
    const above = [...new Set(parents.map((p) => made.get(p)).filter((p) => p !== undefined))]
    const tree = publicTree(commit)
    // 這次提交沒動到公開的檔案，就不留下空的提交
    if (above.length === 1 && line(['rev-parse', `${above[0]}^{tree}`]) === tree) { made.set(commit, above[0]); continue }
    const [authored, committed] = line(['show', '-s', '--date=raw', '--format=%ad%n%cd', commit]).split('\n')
    const env = {
      GIT_AUTHOR_NAME: NAME, GIT_AUTHOR_EMAIL: EMAIL, GIT_AUTHOR_DATE: authored,
      GIT_COMMITTER_NAME: NAME, GIT_COMMITTER_EMAIL: EMAIL, GIT_COMMITTER_DATE: committed,
    }
    made.set(commit, line(['commit-tree', tree, ...above.flatMap((p) => ['-p', p]), '-F', '-'], { input: message(commit), env }))
  }
  return made.get(line(['rev-parse', from]))!
}

try {
  const head = rebuild('HEAD')
  const outside = line(['log', '--format=', '--name-only', head]).split('\n').filter((f) => f && !PUBLIC.some((p) => f === p || f.startsWith(`${p}/`)))
  if (outside.length) throw new Error(`公開版混進了不該公開的檔案：${[...new Set(outside)].join('、')}`)
  const leaks = git(['log', '-p', '--format=%an %ae %cn %ce%n%B', head]).split('\n').filter((l) => PRIVATE.test(l))
  if (leaks.length) throw new Error(`公開版有私人資料，先處理再推：\n${leaks.slice(0, 10).join('\n')}`)
  git(['update-ref', REF, head])

  const live = line(['ls-remote', REMOTE, 'refs/heads/main']).split('\t')[0]
  console.log(live === head ? '線上已經是最新版。' : `準備公開 ${line(['rev-list', '--count', head])} 筆提交，最新是 ${head.slice(0, 7)}。`)
  if (live !== head) console.log(line(['log', '--format=  %h %s', live && line(['cat-file', '-t', live]) === 'commit' ? `${live}..${head}` : head]))
  if (live !== head && process.argv.includes('--push')) {
    git(['push', REMOTE, `${REF}:refs/heads/main`])
    console.log('已推送，GitHub 會自動檢查、建置並更新網頁。')
  } else if (live !== head) console.log('還沒推送。看過上面的提交說明沒有洩漏劇情，再加 --push。')
} finally {
  rmSync(temp, { recursive: true, force: true })
}

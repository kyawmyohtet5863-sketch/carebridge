// Takes every picture in docs/guide/images and writes index.html again:
//
//   node docs/guide/tools/shots.mjs            all pictures
//   node docs/guide/tools/shots.mjs parent-    only names starting with "parent-"
//
// Needs Node 22+, PHP, backend/vendor, web/node_modules, and Edge or Chrome.
// It builds the web app and starts its own API with a temporary database and
// made-up people, so no other database is read or changed.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, openSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { takePictures } from './camera.mjs'
import { pictures } from './content.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const repo = resolve(here, '../../..')
const images = resolve(here, '../images')
const dir = join(tmpdir(), 'carebridge-guide')
const only = process.argv[2] ?? ''
const WEB = 'http://localhost:5199'
const API = 'http://localhost:8123/api/v1'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

rmSync(dir, { recursive: true, force: true })
mkdirSync(dir, { recursive: true })
mkdirSync(images, { recursive: true })
writeFileSync(join(dir, 'db.sqlite'), '')
const env = {
  ...process.env, DB_CONNECTION: 'sqlite', DB_DATABASE: join(dir, 'db.sqlite').replaceAll('\\', '/'), DB_URL: '',
  CACHE_STORE: 'array', CORS_ALLOWED_ORIGINS: WEB, VITE_API_URL: API,
}
function run(command, args, cwd) {
  const r = spawnSync(command, args, { cwd, env, encoding: 'utf8' })
  if (r.status !== 0) throw new Error(`${command} ${args.join(' ')}\n${r.stdout}\n${r.stderr}`)
  return r.stdout
}
const vite = 'node_modules/vite/bin/vite.js'
run('php', ['artisan', 'migrate', '--force'], join(repo, 'backend'))
run('php', ['artisan', 'db:seed', '--class=DemoSeeder', '--force'], join(repo, 'backend'))
const seeded = run('php', [join(here, 'seed.php')], join(repo, 'backend'))
if (!seeded.includes('seeded {')) throw new Error(`The demo class was not created.\n${seeded}`)
const ids = JSON.parse(seeded.slice(seeded.indexOf('seeded {') + 7))
run(process.execPath, [vite, 'build', '--outDir', join(dir, 'dist'), '--emptyOutDir'], join(repo, 'web'))

const log = (name) => { const f = openSync(join(dir, `${name}.log`), 'w'); return ['ignore', f, f] }
const browserPath = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find(existsSync)
const processes = [
  spawn('php', ['-S', 'localhost:8123', '../vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php'], { cwd: join(repo, 'backend/public'), env, stdio: log('api') }),
  spawn(process.execPath, [vite, 'preview', '--outDir', join(dir, 'dist'), '--port', '5199', '--strictPort'], { cwd: join(repo, 'web'), env, stdio: log('web') }),
  spawn(browserPath, ['--headless=new', '--disable-gpu', '--disable-extensions', '--hide-scrollbars', '--remote-debugging-port=9333', `--user-data-dir=${join(dir, 'profile')}`, 'about:blank'], { stdio: 'ignore' }),
]
const stop = () => processes.forEach((p) => (process.platform === 'win32' ? spawnSync('taskkill', ['/PID', String(p.pid), '/T', '/F']) : p.kill()))

try {
  for (const url of [`${API}/school`, `${WEB}/`, 'http://127.0.0.1:9333/json']) {
    for (let i = 0; !(await fetch(url).then((r) => r.ok).catch(() => false)); i++) {
      if (i > 60) throw new Error(`not up: ${url}`)
      await sleep(500)
    }
  }
  const target = (await fetch('http://127.0.0.1:9333/json').then((r) => r.json())).find((t) => t.type === 'page')
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((r) => (ws.onopen = r))
  let id = 0
  const waiting = new Map()
  const send = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })) })
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data)
    if (m.id) { waiting.get(m.id)(m); waiting.delete(m.id) }
    if (m.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: true })
    if (m.method === 'Runtime.exceptionThrown') throw new Error(m.params.exceptionDetails.exception?.description)
  }
  for (const d of ['Page', 'Runtime']) await send(`${d}.enable`)
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] })
  await takePictures({ send, sleep, images, ids, WEB, pictures: pictures.filter((p) => p.name.startsWith(only)) })
  await send('Browser.close')
} finally {
  stop()
}
await import('./build.mjs').then(({ build }) => build())
process.exit(process.exitCode ?? 0)

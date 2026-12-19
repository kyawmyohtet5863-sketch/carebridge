// Puts the step numbers on screenshots of the phone app and writes index.html again:
//
//   node docs/guide/tools/app-shots.mjs <folder>
//
// The folder holds one screenshot for each `app:` name in content.mjs, such as
// children.png: 1080 x 2400 pixels, taken with `adb exec-out screencap -p` on a
// test phone signed in to a test server with made-up people, in English and the
// light theme. A step's box is [left, top, right, bottom] in screenshot pixels;
// `top` and `bottom` choose the part of the screen the picture shows.
// Needs Node 22+ and Edge or Chrome.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { appPictures } from './content.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const images = resolve(here, '../images')
const shots = resolve(process.argv[2] ?? '')
if (!process.argv[2]) throw new Error('Give the folder with the screenshots.')
const missing = appPictures.filter((p) => !existsSync(join(shots, `${p.app}.png`))).map((p) => `${p.app}.png`)
if (missing.length) throw new Error(`Missing in ${shots}: ${missing.join(', ')}`)

const width = 390
const k = width / 1080
const dir = join(tmpdir(), 'carebridge-app-shots')
rmSync(dir, { recursive: true, force: true })
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** The picture as a page: the screenshot, cut and scaled, with the boxes and numbers of camera.mjs. */
function page({ app, top, bottom, marks }) {
  const height = Math.round((bottom - top) * k)
  const boxes = Object.entries(marks).map(([step, [x1, y1, x2, y2]]) => {
    const left = Math.max(2, x1 * k - 4)
    const right = Math.min(width - 2, x2 * k + 4)
    const boxTop = (y1 - top) * k - 4
    const boxHeight = (y2 - y1) * k + 8
    // A small box gets its number beside it, so the number does not hide the next button.
    const dot = right < 300
      ? `left:${right + 6}px;top:${boxTop + boxHeight / 2 - 13}px`
      : `left:${Math.min(right - 20, width - 28)}px;top:${Math.max(3, boxTop - 16)}px`
    return `<div class="box" style="left:${left}px;top:${boxTop}px;width:${right - left}px;height:${boxHeight}px"></div><div class="dot" style="${dot}">${step}</div>`
  }).join('')
  const html = `<!doctype html><style>
html, body { margin: 0; overflow: hidden }
.picture { position: relative; width: ${width}px; height: ${height}px; overflow: hidden }
img { position: absolute; left: 0; top: ${-top * k}px; width: ${width}px }
.box { position: absolute; box-sizing: border-box; border: 2.5px solid #c2410c; border-radius: 8px }
.dot { position: absolute; width: 26px; height: 26px; border-radius: 50%; background: #c2410c; color: #fff; font: 700 15px/26px Arial, sans-serif; text-align: center; box-shadow: 0 0 0 2px #fff }
</style><div class="picture"><img src="${pathToFileURL(join(shots, `${app}.png`)).href}">${boxes}</div>`
  return { html, height }
}

const browserPath = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find(existsSync)
const browser = spawn(browserPath, ['--headless=new', '--disable-gpu', '--disable-extensions', '--hide-scrollbars', '--allow-file-access-from-files', '--remote-debugging-port=9334', `--user-data-dir=${join(dir, 'profile')}`, 'about:blank'], { stdio: 'ignore' })
try {
  let targets
  for (let i = 0; !(targets = await fetch('http://127.0.0.1:9334/json').then((r) => r.json()).catch(() => null)); i++) {
    if (i > 60) throw new Error('The browser did not start.')
    await sleep(500)
  }
  const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl)
  await new Promise((r) => (ws.onopen = r))
  let id = 0
  const waiting = new Map()
  const send = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })) })
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { waiting.get(m.id)(m); waiting.delete(m.id) } }
  await send('Page.enable')
  for (const picture of appPictures) {
    const { html, height } = page(picture)
    const file = join(dir, 'picture.html')
    writeFileSync(file, html)
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1.5, mobile: true })
    await send('Page.navigate', { url: pathToFileURL(file).href })
    await sleep(1200)
    const { result } = await send('Page.captureScreenshot', { format: 'webp', quality: 88, clip: { x: 0, y: 0, width, height, scale: 1 } })
    writeFileSync(join(images, `${picture.name}.webp`), Buffer.from(result.data, 'base64'))
    console.log('ok  ', picture.name, `${width}x${height}`)
  }
  await send('Browser.close')
} finally {
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(browser.pid), '/T', '/F'])
  else browser.kill()
}
await import('./build.mjs').then(({ build }) => build())
process.exit(process.exitCode ?? 0)

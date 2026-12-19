// Opens each page in the browser, does the few clicks a picture needs, puts the
// step numbers on it and saves it.
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** Runs in the page: finds elements (finders: see content.mjs) and numbers them. */
function pageTools() {
  const tidy = (text) => text.trim().replace(/\s+/g, ' ')
  const seen = (e) => e.getClientRects().length > 0
  window.guideFind = (finder) => {
    const [, kind, text, n] = finder.match(/^(b|f|t|css):(.*?)(?:#(\d+))?$/)
    const at = Number(n ?? 0)
    if (kind === 'css') return [...document.querySelectorAll(text)].filter(seen)[at]
    if (kind === 'b') {
      return [...document.querySelectorAll('main a, main button, main label, header a, header button')].filter(seen)
        .filter((e) => tidy(e.getAttribute('aria-label') ?? '') === text || tidy(e.textContent) === text)[at]
    }
    if (kind === 'f') {
      const label = [...document.querySelectorAll('label, legend')].filter(seen).find((e) => tidy(e.textContent).startsWith(text))
      return label && (label.htmlFor ? document.getElementById(label.htmlFor) : (label.querySelector('input, select, textarea') ?? label))
    }
    const hits = [...document.querySelectorAll('main *, header *')].filter((e) => seen(e) && tidy(e.textContent).startsWith(text))
    return hits.filter((e) => !hits.some((other) => other !== e && e.contains(other)))[at]
  }
  window.guideMark = (marks) => {
    for (const [step, finder] of Object.entries(marks)) {
      const found = window.guideFind(finder)
      let area = found.closest('a, button') ?? found
      // Plain words (a heading, a link without a border): around the words, with the number beside them.
      const look = getComputedStyle(area)
      const words = /^[bt]:/.test(finder) && !found.closest('label') && look.borderTopWidth === '0px' && look.backgroundColor === 'rgba(0, 0, 0, 0)'
      if (words) {
        area = document.createRange()
        area.selectNodeContents(found)
      }
      const b = area.getBoundingClientRect()
      const left = Math.max(2, b.left + scrollX - 4)
      const right = Math.min(document.documentElement.clientWidth - 2, b.right + scrollX + 4)
      const add = (text, css) => {
        const e = document.createElement('div')
        e.className = 'guide-mark'
        e.textContent = text
        e.style.cssText = `position:absolute;z-index:9999;pointer-events:none;box-sizing:border-box;${css}`
        document.body.append(e)
      }
      add('', `border:2.5px solid #c2410c;border-radius:8px;left:${left}px;top:${b.top + scrollY - 4}px;width:${right - left}px;height:${b.height + 8}px`)
      const dotLeft = Math.min(words ? right + 4 : right - 20, document.documentElement.clientWidth - 28)
      const dotTop = words ? b.top + scrollY + b.height / 2 - 13 : b.top + scrollY - 20
      add(step, `width:26px;height:26px;border-radius:50%;background:#c2410c;color:#fff;font:700 15px/26px Arial,sans-serif;text-align:center;box-shadow:0 0 0 2px #fff;left:${dotLeft}px;top:${Math.max(3, dotTop)}px`)
    }
  }
}

export async function takePictures({ send, sleep, images, pictures, ids, WEB }) {
  const js = async (expression) => {
    const { result } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (result.exceptionDetails) throw new Error(`${expression.slice(0, 200)}\n${result.exceptionDetails.exception?.description}`)
    return result.result?.value
  }
  const until = async (expression) => {
    for (let i = 0; i < 50; i++) {
      if (await js(`Boolean(${expression})`)) return
      await sleep(200)
    }
    throw new Error(`not found: ${expression}`)
  }
  const find = (finder) => `guideFind(${JSON.stringify(finder)})`
  const open = async (path) => {
    await send('Page.navigate', { url: WEB + path })
    await sleep(700)
    await until(`document.querySelector('main h1') && !document.body.innerText.includes('Loading…')`)
    await sleep(400)
    await js(`(${pageTools})()`)
  }
  const fill = async (finder, text) => {
    await until(find(finder))
    await js(`(() => {
      const e = ${find(finder)}
      const type = e.tagName === 'TEXTAREA' ? HTMLTextAreaElement : HTMLInputElement
      Object.getOwnPropertyDescriptor(type.prototype, 'value').set.call(e, ${JSON.stringify(text)})
      e.dispatchEvent(new Event('input', { bubbles: true }))
    })()`)
  }
  const does = {
    fill,
    wait: (finder) => until(find(finder)),
    click: async (finder) => {
      await until(find(finder))
      await js(`${find(finder)}.click()`)
      await sleep(900)
    },
    choose: async (finder, text) => {
      const option = `[...${find(finder)}.options].find((o) => o.textContent.includes(${JSON.stringify(text)}))`
      await until(`${find(finder)} && ${option}`)
      await js(`(() => { const e = ${find(finder)}; e.value = ${option}.value; e.dispatchEvent(new Event('change', { bubbles: true })) })()`)
      await sleep(1200)
    },
  }
  const edge = (finder, side) => js(`${find(finder)}.getBoundingClientRect().${side} + scrollY`)

  let signedIn = null
  let failed = 0
  for (const picture of pictures) {
    try {
      const width = picture.phone ? 390 : 1040
      await send('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1.5, mobile: Boolean(picture.phone) })
      if (picture.as !== signedIn) {
        await open('/login')
        await js('localStorage.clear()')
        await open('/login')
        if (picture.as) {
          await fill('f:Email', `${picture.as}@carebridge.test`)
          await fill('f:Password', 'password')
          await js(`document.querySelector('form button[type=submit]').click()`)
          await until(`!document.body.innerText.includes('Forgotten your password')`)
          await sleep(800)
        }
        signedIn = picture.as
      }
      await open(picture.path.replace(/\{(\w+)\}/g, (_, key) => ids[key]))
      for (const [what, ...args] of picture.do ?? []) await does[what](...args)
      await js('document.activeElement?.blur()')
      for (const finder of Object.values(picture.marks)) await until(find(finder))
      await js(`guideMark(${JSON.stringify(picture.marks)})`)
      const top = picture.from ? Math.max(0, (await edge(picture.from, 'top')) - 24) : 0
      // The menu of the Administration panel is longer than most pages: only as much of it as needed.
      const page = await js(`Math.max(...[...document.querySelectorAll(document.querySelector('main nav + div') ? 'header, main nav + div > *, .guide-mark' : 'header, main > *, .guide-mark')].map((e) => e.getBoundingClientRect().bottom + scrollY))`)
      const bottom = Math.min(page + 12, picture.to ? (await edge(picture.to, 'bottom')) + 16 : Infinity, picture.height ?? Infinity)
      const { result } = await send('Page.captureScreenshot', {
        format: 'webp', quality: 88, captureBeyondViewport: true, clip: { x: 0, y: top, width, height: Math.ceil(bottom - top), scale: 1 },
      })
      writeFileSync(join(images, `${picture.name}.webp`), Buffer.from(result.data, 'base64'))
      console.log('ok  ', picture.name, `${width}x${Math.ceil(bottom - top)}`)
    } catch (error) {
      failed++
      console.log('FAIL', picture.name, String(error.message).slice(0, 400))
    }
  }
  if (failed) throw new Error(`${failed} pictures were not taken.`)
}

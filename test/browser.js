// Only a disposable local server is used. No player data or running Zoo is touched.
import { chromium } from 'playwright'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { mkdirSync, readFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { createZoo } from '../src/server.js'

mkdirSync('test-results', { recursive: true })
const browser = await chromium.launch({ channel: process.env.ZOO_BROWSER || 'chrome' })
const server = createServer().listen(0, '127.0.0.1')
await once(server, 'listening')
const base = 'http://127.0.0.1:' + server.address().port
const zoo = createZoo({ base, path: ':memory:' })
server.on('request', zoo.app)
const pages = [],
  errors = [],
  external = []

// Observe the strings the app actually paints. A p5 draw is synchronous, so a microtask
// publishes one complete frame. Account for canvas transforms, alignment and HiDPI scaling.
function observePaint() {
  const proto = CanvasRenderingContext2D.prototype
  const paint = proto.fillText
  let frame
  proto.fillText = function (text, x, y, ...rest) {
    paint.call(this, text, x, y, ...rest)
    const canvas = this.canvas
    if (!canvas.isConnected || !this.globalAlpha || !String(text).trim()) return
    if (!frame) {
      frame = []
      queueMicrotask(() => {
        window.paintedText = frame
        window.paintedFrame = (window.paintedFrame || 0) + 1
        frame = null
      })
    }
    const rect = canvas.getBoundingClientRect()
    const bounds = this.measureText(text)
    const center = this.getTransform().transformPoint({
      x: x + (bounds.actualBoundingBoxRight - bounds.actualBoundingBoxLeft) / 2,
      y: y + (bounds.actualBoundingBoxDescent - bounds.actualBoundingBoxAscent) / 2,
    })
    const px = rect.left + (center.x * rect.width) / canvas.width
    const py = rect.top + (center.y * rect.height) / canvas.height
    if (px >= 0 && px < innerWidth && py >= 0 && py < innerHeight)
      frame.push({ text: String(text), x: px, y: py })
  }
}

async function label(page, name, absent = false) {
  const match = typeof name === 'string' ? { text: name } : { pattern: name.source, flags: name.flags }
  const result = await page
    .waitForFunction(
      ({ text, pattern, flags, absent }) => {
        const regex = pattern && new RegExp(pattern, flags)
        const item = window.paintedText?.findLast((p) => (regex ? regex.test(p.text) : p.text === text))
        return absent ? !item : item
      },
      { ...match, absent },
    )
    .catch((err) => {
      throw new Error((absent ? 'Still visible: ' : 'Not painted: ') + name, { cause: err })
    })
  return result.jsonValue()
}
async function nextPaint(page) {
  const frame = await page.evaluate(() => window.paintedFrame)
  await page.waitForFunction((previous) => window.paintedFrame > previous, frame)
}
async function click(page, name) {
  const { x, y } = await label(page, name)
  if (page.viewportSize().width < 600) await page.touchscreen.tap(x, y)
  else await page.mouse.click(x, y)
  // Do not hit a stale label while switching panels (an Inbox row may have the same
  // text as a notification on the preceding frame).
  await nextPaint(page)
}
async function type(page, field, text) {
  await click(page, field)
  await page.waitForFunction(() => document.activeElement instanceof HTMLInputElement)
  await page.keyboard.insertText(text)
}
async function escape(page, previous) {
  await page.keyboard.press('Escape')
  if (previous) await label(page, previous, true)
}
// Trigger the normal tab-resume refresh instead of sleeping for a full polling period.
const refresh = (page) => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
const photo = (page, name) => page.screenshot({ path: 'test-results/' + name + '.png' })

async function surface(page) {
  assert.equal(await page.locator('canvas:visible').count(), 1)
  const box = await page.locator('canvas:visible').boundingBox()
  const { width, height } = page.viewportSize()
  assert.ok(Math.abs(box.width - width) < 2 && Math.abs(box.height - height) < 2, 'canvas covers viewport')
  const others = await page.evaluate(() =>
    Array.from(document.querySelectorAll('body *'))
      .filter((el) => {
        if (el.matches('canvas') || el.querySelector('canvas')) return false
        return (
          el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
          el.getBoundingClientRect().width > 0 &&
          el.getBoundingClientRect().height > 0
        )
      })
      .map((el) => el.tagName),
  )
  assert.deepEqual(others, [], 'visible controls are painted on the canvas')
}

async function user(width, height) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1.5,
    reducedMotion: 'no-preference',
    isMobile: width < 600,
    hasTouch: width < 600,
  })
  await context.addInitScript(observePaint)
  const page = await context.newPage()
  pages.push(page)
  page.on('pageerror', (e) => errors.push(e))
  page.setDefaultTimeout(12000)
  await page.route('**/*', (route) => {
    const url = route.request().url()
    if (!url.startsWith(base + '/') && !url.startsWith('blob:')) {
      external.push(url)
      return route.abort()
    }
    return route.continue()
  })
  await page.goto(base)
  await label(page, 'Field')
  await label(page, 'Publish')
  await label(page, '2 in field')
  await surface(page)
  return page
}
async function save(page, name) {
  const [download] = await Promise.all([page.waitForEvent('download'), click(page, name)])
  assert.equal(download.suggestedFilename(), 'sketch.js')
  const source = readFileSync(await download.path(), 'utf8')
  assert.match(source, /^\/\/ ZOO\/1 /)
  assert.doesNotMatch(source, /inviteCode|zoo_(web|mcp|hook)_/)
  return source
}
async function runExport(sketch) {
  // Only our own export is executed in a separate, disconnected browser page.
  const pg = await browser.newPage()
  pg.on('pageerror', (err) => errors.push(err))
  await pg.route('**/*', (r) => r.abort())
  await pg.addScriptTag({ path: 'node_modules/p5/lib/p5.min.js' })
  await pg.addScriptTag({ content: sketch })
  await pg.evaluate(() => {
    new window.p5()
  })
  await pg.waitForFunction(() => window.frameCount > 5)
  await pg.mouse.click(260, 165)
  assert.equal(await pg.locator('canvas').getAttribute('width'), '800')
  assert.equal(await pg.locator('canvas').getAttribute('height'), '600')
  await photo(pg, 'souvenir')
  await pg.close()
}
const responseFor = (page, path, accepts = () => true) =>
  page.waitForResponse(
    async (response) =>
      response.ok() && new URL(response.url()).pathname === '/api/' + path && accepts(await response.json()),
  )
async function generate(page, scope) {
  // Observe the result of the UI action without copying secrets onto the system clipboard.
  const [response] = await Promise.all([responseFor(page, 'credential'), click(page, 'Generate key')])
  const { token } = await response.json()
  assert.ok(token.startsWith('zoo_' + scope + '_'))
  await label(page, 'Copy key')
  assert.ok(!(await page.evaluate((key) => window.paintedText.some((t) => t.text.includes(key)), token)))
  return token
}

async function subscribe(page, name) {
  await click(page, name)
  await Promise.all([responseFor(page, 'subscribe', (r) => r.mode === 'follow'), click(page, 'Subscribe')])
  await label(page, 'Local ability')
  await escape(page, 'Gift .js')
}

async function publish(page, url, title, headline) {
  await click(page, 'Publish')
  await type(page, 'URL', url)
  await type(page, 'Title', title)
  await Promise.all([responseFor(page, 'publish'), click(page, 'Publish link')])
  await label(page, 'Journal')
  await label(page, headline)
  await escape(page, headline)
}

async function chat(a, b) {
  // Both players are still in A's park. The imported edition later in the test
  // will also be called 栗子 but cannot consent or receive messages.
  await click(a, '汤圆')
  await click(a, 'Talk')
  await Promise.all([responseFor(a, 'move'), click(a, 'Move closer')])
  await Promise.all([responseFor(b, 'park', (p) => p.nearby.some((v) => v.otherPositioned)), refresh(b)])
  await click(b, '栗子')
  await click(b, 'Talk')
  await Promise.all([responseFor(b, 'move'), click(b, 'Move closer')])
  await refresh(a)
  await label(a, 'Agree to chat')
  await label(b, 'Agree to chat')
  await Promise.all([
    responseFor(a, 'talk', (r) => r.mine && !r.theirs && !r.active && !r.messages.length),
    click(a, 'Agree to chat'),
  ])
  await label(a, 'Withdraw')
  await label(a, 'Message', true)
  await Promise.all([responseFor(b, 'talk', (r) => r.active), click(b, 'Agree to chat')])
  await refresh(a)
  await type(a, 'Message', '林间密语')
  await Promise.all([responseFor(a, 'talk', (r) => r.messages.at(-1)?.text === '林间密语'), click(a, 'Send')])
  await refresh(b)
  await label(b, /林间密语/)
  await surface(b)
  await photo(b, 'nearby')
  await Promise.all([responseFor(b, 'talk', (r) => !r.active && !r.messages.length), click(b, 'End chat')])
  await refresh(a)
  await label(a, 'End chat', true)
  await label(a, /林间密语/, true)
  await escape(a)
  await escape(b)
}

async function creatorPage() {
  const { author, animal } = JSON.parse(readFileSync('animals/suhan1996.json', 'utf8'))
  const profile = base + '/@' + author.handle
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  page.setDefaultTimeout(6000)
  await page.addInitScript(observePaint)
  await page.addInitScript(() => {
    window.open = (value) => {
      window.opened = value
    }
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (value) => {
          window.copied = value
        },
      },
    })
  })
  const apiCalls = []
  page.on('pageerror', (e) => errors.push(e))
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== base) {
      external.push(url.hostname)
      return route.abort()
    }
    if (url.pathname.startsWith('/api/')) apiCalls.push(url.pathname)
    return route.continue()
  })
  await page.goto(profile)
  await label(page, author.name)
  if (author.email) await label(page, author.email)
  await surface(page)
  await click(page, 'Copy profile link')
  assert.equal(await page.evaluate(() => window.copied), profile)
  for (const link of author.links) {
    await click(page, link.title)
    assert.equal(await page.evaluate(() => window.opened), link.url)
  }
  await photo(page, 'creator-mobile')
  await page.setViewportSize({ width: 1366, height: 832 })
  await nextPaint(page)
  await surface(page)
  await photo(page, 'creator')
  assert.deepEqual(apiCalls, [], 'opening an author page never creates a visitor')
  const meet = await label(page, 'Meet ' + animal.name + ' in Zoo')
  await page.mouse.click(meet.x, meet.y)
  await label(page, 'Subscribe')
  assert.ok(apiCalls.includes('/api/session'))
  if (author.email) await label(page, author.email)
  await click(page, 'Copy profile link')
  assert.equal(await page.evaluate(() => window.copied), profile)
  await page.close()
}

try {
  const a = await user(1440, 900)
  await label(a, '栗子')
  await photo(a, 'desktop')
  await click(a, 'Field')
  await label(a, '桃桃')
  await label(a, '5 in field')
  await click(a, 'Join field')
  await label(a, '6 in field')
  await photo(a, 'field')
  // Hover the flamingo without clicking. Watch for stroked outline ellipses and partial
  // selection arcs, while allowing filled eyes, the shoreline and full ripple circles.
  const flamingo = await label(a, '桃桃')
  await a.mouse.move(flamingo.x, flamingo.y - 65)
  await nextPaint(a)
  const outlines = await a.locator('canvas:visible').evaluate(async (canvas) => {
    const ctx = canvas.getContext('2d')
    const original = CanvasRenderingContext2D.prototype
    const marks = []
    let shape
    for (const op of ['beginPath', 'arc', 'ellipse', 'stroke']) {
      ctx[op] = function (...args) {
        if (op === 'beginPath') shape = null
        if (op === 'arc' && args[2] > 40 && Math.abs(args[4] - args[3]) < Math.PI) shape = 'arc'
        if (op === 'ellipse' && Math.min(args[2], args[3]) > 40) shape = 'ellipse'
        if (op === 'stroke' && !args.length && shape) marks.push(shape)
        return original[op].apply(this, args)
      }
    }
    const until = window.paintedFrame + 3
    while (window.paintedFrame < until) await new Promise(requestAnimationFrame)
    for (const op of ['beginPath', 'arc', 'ellipse', 'stroke']) delete ctx[op]
    return { cursor: canvas.style.cursor, marks }
  })
  assert.deepEqual(outlines, { cursor: 'pointer', marks: [] }, 'hovering a flamingo draws no outlines')
  await click(a, '栗子')
  await label(a, 'Export .js')
  await surface(a)
  await photo(a, 'wardrobe')
  const single = await save(a, 'Export .js')
  assert.equal(JSON.parse(single.split('\n')[0].slice(9)).length, 1)
  await escape(a, 'Export .js')
  await click(a, '栗子')
  await label(a, 'Your animal')
  await click(a, 'Feed')
  await label(a, /成长 \+1/)
  await click(a, '栗子')
  await label(a, /1 OF 6/)
  await click(a, 'Feed with tokens')
  await type(a, 'Token count', '1000')
  await a.keyboard.press('Enter')
  await label(a, /成长 \+2/)
  await click(a, 'Invite')
  const { text: code } = await label(a, /^[0-9A-Z]{8}$/)
  await escape(a, 'Copy code')
  await click(a, 'My space')
  await label(a, '2 in field')

  const b = await user(390, 844)
  await label(b, '汤圆')
  await photo(b, 'mobile')
  await click(b, 'Visit')
  await type(b, 'Invite code', code)
  await click(b, 'Enter')
  await label(b, 'Return home')
  await refresh(a)
  await label(a, '汤圆')
  await label(b, '栗子')
  await subscribe(a, '汤圆')
  await subscribe(b, '栗子')
  await publish(a, 'https://www.youtube.com/watch?v=demo', '两只动物', '两只动物')
  await click(b, 'Journal')
  await label(b, '两只动物')
  await label(b, 'www.youtube.com')
  await label(b, 'VIDEO')
  await surface(b)
  await photo(b, 'journal')
  await click(b, '两只动物')
  await label(b, 'Open link')
  await label(b, /youtube\.com\/watch/)
  await photo(b, 'letter')
  assert.deepEqual(external, [], 'reading a journal entry must not fetch the linked site')
  await escape(b, 'Open link')

  // Keep the untrusted-title regression separate from the normal reading flow.
  await publish(a, 'https://example.org/next', '两只动物 <img src=x>', /img src=x/)
  await click(b, 'Journal')
  await click(b, 'Refresh')
  await label(b, /img src=x/)
  assert.equal(await b.locator('img').count(), 0)
  await escape(b, /img src=x/)

  await click(b, '栗子')
  await label(b, 'Gift .js')
  await click(b, 'Wave')
  await refresh(a)
  await label(a, /挥了挥手/)
  await click(a, '汤圆')
  await label(a, 'Gift .js')
  await click(a, 'Wave')
  await refresh(b)
  await label(b, /互相挥手/)
  await click(a, 'Inbox')
  await click(a, 'Duets')
  await click(a, /互相挥手/)
  const pair = await save(a, 'Download .js')
  await photo(a, 'duet')
  assert.equal(JSON.parse(pair.split('\n')[0].slice(9)).length, 2)
  assert.ok(!pair.includes('youtube') && !pair.includes(code))
  await runExport(pair)
  await escape(a, 'Download .js')

  await chat(a, b)
  await click(b, '汤圆')
  const [picker] = await Promise.all([b.waitForEvent('filechooser'), click(b, 'Import .js')])
  const imported = responseFor(b, 'park', (park) => park.mine && park.animals.some((p) => p.kind === 'souvenir'))
  await picker.setFiles({
    name: 'sketch.js',
    mimeType: 'text/javascript',
    buffer: Buffer.from(single + '\nthrow Error("untrusted code ran")'),
  })
  await imported
  await label(b, '栗子')
  await click(a, '汤圆')
  await click(a, 'Gift .js')
  await click(a, 'Confirm gift')
  // Wait for the gift itself. The earlier import toast can also mention 纪念动物.
  await refresh(b)
  await label(b, /送给.*纪念动物/)
  await click(b, 'Inbox')
  await click(b, 'Gifts')
  await click(b, /送给.*纪念动物/)
  await Promise.all([
    responseFor(b, 'park', (park) => park.animals.filter((p) => p.kind === 'souvenir').length === 2),
    click(b, 'Collect'),
  ])
  await click(b, 'Connect AI')
  await click(b, 'Manual setup')
  const mcp = await generate(b, 'mcp')
  if (process.env.ZOO_CHECK_CODEX === '1') {
    const { spawn } = await import('node:child_process')
    const cli = spawn(process.execPath, ['scripts/connect.mjs', 'codex', '--check'], {
      env: { ...process.env, ZOO_PORT: String(server.address().port), ZOO_TOKEN: mcp },
      stdio: ['ignore', 'ignore', 'inherit'],
    })
    assert.equal((await once(cli, 'exit'))[0], 0)
  }
  await click(b, 'Webhook')
  const hook = await generate(b, 'hook')
  await escape(b, 'Copy key')
  const updated = responseFor(b, 'me', (me) => me.today.earned === 2)
  for (let i = 0; i < 2; i++) {
    const response = await fetch(base + '/webhook', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + hook, 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'feed', eventId: 'editor-345', tokens: 1800 }),
    })
    assert.equal(response.status, 200)
    const data = await response.json()
    assert.equal(!!data.duplicate, i === 1)
  }
  await refresh(b)
  await updated
  await click(b, '汤圆')
  await label(b, /2 OF 6/)
  await escape(b, 'Export .js')
  await b.reload()
  await label(b, '汤圆')
  await click(b, 'My space')
  await label(b, '4 in field')
  await click(b, '汤圆')
  await click(b, 'Settings')
  await Promise.all([responseFor(b, 'me', (me) => me.receive === 'off'), click(b, 'No one')])
  await click(b, 'Recall all visits')
  await refresh(a)
  await label(a, '2 in field')
  await click(a, 'Field')
  await label(a, '6 in field')
  await click(a, 'Studio')
  await label(a, '1.00×')
  const canvas = a.locator('canvas:visible')
  for (let i = 0; i < 8 && (await canvas.getAttribute('aria-label')) !== 'Playback speed'; i++) {
    await a.keyboard.press('Tab')
    await nextPaint(a)
  }
  assert.equal(await canvas.getAttribute('aria-label'), 'Playback speed')
  await a.keyboard.press('ArrowRight')
  await label(a, '1.05×')
  await click(a, 'Ink')
  await photo(a, 'studio')
  await click(a, '中文')
  await label(a, 'EN')
  await escape(a, '播放速度')
  await a.reload()
  await click(a, '工作室')
  await label(a, '播放速度')
  await label(a, '1.05×')
  assert.ok(
    await canvas.evaluate((el) => el.getContext('2d').getImageData(1, 1, 1, 1).data[0] < 90),
    'Ink persisted',
  )
  await surface(a)
  await creatorPage()
  const preview = await browser.newPage()
  preview.on('pageerror', (e) => errors.push(e))
  for (const tab of ['', '?duet']) {
    await preview.goto(new URL('../examples/index.html' + tab, import.meta.url).href)
    await preview.locator('canvas').first().waitFor({ timeout: 3000 })
    await preview.waitForFunction(() => window.frameCount >= 4, null, { timeout: 3000 })
  }
  await preview.close()
  assert.deepEqual(errors, [])
  assert.deepEqual(external, [])
  console.log(
    'Passed single-canvas desktop + touch, visits, subscriptions, Journal, waves, private chat, p5 export and import, gifts, keys, webhook and reload.',
  )
} catch (err) {
  for (const [i, page] of pages.entries()) {
    await photo(page, 'failed-' + i).catch(() => {})
    const labels = await page
      .evaluate(() =>
        window.paintedText?.slice(-30).map((t) => t.text.replace(/zoo_(web|hook|mcp)_\S+/g, '[secret]')),
      )
      .catch(() => [])
    console.error('Canvas ' + i, labels)
  }
  console.error(errors)
  throw err
} finally {
  await browser.close()
  zoo.close()
  server.close()
}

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
const founder = JSON.parse(readFileSync('animals/suhan1996.json', 'utf8'))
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

async function label(page, name) {
  const match = typeof name === 'string' ? { text: name } : { pattern: name.source, flags: name.flags }
  const result = await page
    .waitForFunction(({ text, pattern, flags }) => {
      const regex = pattern && new RegExp(pattern, flags)
      return window.paintedText?.findLast((p) => (regex ? regex.test(p.text) : p.text === text))
    }, match)
    .catch((err) => {
      throw new Error('Not painted: ' + name, { cause: err })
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
  // Wait for the new panel before reading labels again.
  await nextPaint(page)
}
const photo = (page, name) => page.screenshot({ path: 'test-results/' + name + '.png' })

const responseFor = (page, path) =>
  page.waitForResponse((r) => r.ok() && new URL(r.url()).pathname === '/api/' + path)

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

async function canvas(width, height) {
  const context = await browser.newContext({
    viewport: { width, height },
    locale: 'en-US',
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
  return page
}

async function loadReader(page, navigate) {
  const [account, park] = await Promise.all([responseFor(page, 'me'), responseFor(page, 'park'), navigate()])
  const me = await account.json()
  assert.equal(me.hasAnimal, false)
  assert.deepEqual(Object.keys(me.pet), ['id'])
  assert.ok(me.pet.id && me.pet.id !== 'creator_suhan1996')
  return { id: me.pet.id, animals: (await park.json()).animals }
}

async function checkCapi(page, reader) {
  assert.equal(reader.animals.length, 1)
  const { id, name, species, color, mine, author } = reader.animals[0]
  assert.equal(id, 'creator_suhan1996')
  assert.equal(mine, false)
  assert.equal(author.name, 'Han Su')
  assert.deepEqual({ name, species, color }, founder.animal)
  await label(page, 'Capi')
  await surface(page)
  assert.deepEqual(await page.evaluate(() => window.paintedText.map((item) => item.text)), ['Capi'])
}

async function start(width, height, screenshot) {
  const page = await canvas(width, height)
  const reader = await loadReader(page, () => page.goto(base))
  await checkCapi(page, reader)
  await photo(page, screenshot)
  await click(page, 'Capi')
  for (const item of ['Han Su', 'RSS', 'MCP', 'Unsubscribe']) await label(page, item)
  const labels = await page.evaluate(() => window.paintedText.map((item) => item.text))
  for (const action of ['Appearance', 'Name', 'Save', 'Ability', 'Local ability', 'Share link', 'Publish'])
    assert.ok(!labels.includes(action), 'readers must not see ' + action)
  await surface(page)
  if (width < 600) {
    await click(page, 'MCP')
    await label(page, 'Copy MCP link')
    const text = await page.evaluate(() => window.paintedText.map((p) => p.text).join(''))
    assert.ok(text.includes('/mcp/capi'), text)
    assert.doesNotMatch(text, /Webhook|Disconnect apps/)
  }
  return { page, id: reader.id }
}

async function resubscribe(desktop, mobile) {
  const page = desktop.page
  const { x, y } = await label(page, 'Unsubscribe')
  const removed = await loadReader(page, () => page.mouse.click(x, y))
  assert.deepEqual(removed.animals, [])
  const empty = await loadReader(page, () => page.reload())
  assert.equal(empty.id, desktop.id)
  assert.deepEqual(empty.animals, [])
  // The other reader still subscribes to the same public animal.
  const other = await loadReader(mobile.page, () => mobile.page.reload())
  assert.equal(other.id, mobile.id)
  await checkCapi(mobile.page, other)
  await page.mouse.click(90, 58) // Canvas logo opens the library even when there are no animals.
  await label(page, 'Library')
  await label(page, 'Create my animal')
  await click(page, 'Capi')
  await Promise.all([responseFor(page, 'subscribe'), click(page, 'Subscribe')])
  await label(page, 'Unsubscribe')
  const restored = await loadReader(page, () => page.reload())
  assert.equal(restored.id, desktop.id)
  await checkCapi(page, restored)
}

async function creatorPage() {
  const page = await canvas(390, 844)
  const calls = []
  page.on('request', (r) => {
    if (new URL(r.url()).pathname.startsWith('/api/')) calls.push(r.url())
  })
  await page.goto(base + '/@' + founder.author.handle)
  await label(page, 'Han Su')
  await label(page, /^Capi\s+\/\s+Capybara$/)
  if (founder.author.email) await label(page, founder.author.email)
  for (const link of founder.author.links) await label(page, link.title)
  await surface(page)
  await photo(page, 'creator-mobile')
  await page.setViewportSize({ width: 1366, height: 832 })
  await nextPaint(page)
  await label(page, 'Meet Capi in Zoo')
  await surface(page)
  await photo(page, 'creator')
  assert.deepEqual(calls, [], 'opening a creator profile never creates a visitor')
}

try {
  assert.equal(founder.animal.name, 'Capi')
  assert.equal(founder.animal.species, 'capybara')
  const desktop = await start(1440, 900, 'desktop')
  const mobile = await start(390, 844, 'mobile')
  assert.notEqual(desktop.id, mobile.id)
  await resubscribe(desktop, mobile)
  await creatorPage()
  assert.deepEqual(errors, [])
  assert.deepEqual(external, [])
  console.log('Passed shared read-only Capi, independent subscriptions, desktop and touch, and creator profile.')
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

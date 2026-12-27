// Only a disposable local server is used. No player data or running Zoo is touched.
import { chromium } from 'playwright'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { mkdirSync, readFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { validateCreator } from '../src/creators.js'
import { createZoo } from '../src/server.js'
import { creatorFeed, directoryRss, rss } from '../src/library.js'
import { readAnimals } from '../public/client.js'
import { species } from '../public/animals.js'
import { starterAnimal } from '../public/starter.js'

mkdirSync('test-results', { recursive: true })
const browser = await chromium.launch({ channel: process.env.ZOO_BROWSER || 'chrome' })
const server = createServer().listen(0, '127.0.0.1')
await once(server, 'listening')
const base = 'http://127.0.0.1:' + server.address().port
const zoo = createZoo({ base })
server.on('request', zoo.app)
const founder = JSON.parse(readFileSync('animals/suhan1996.json', 'utf8'))
const pages = [],
  errors = [],
  forbidden = [],
  reads = new Set()

// Observe the strings the app actually paints. A p5 draw is synchronous, so a microtask
// publishes one complete frame. Account for canvas transforms, alignment and HiDPI scaling.
function observePaint() {
  const proto = CanvasRenderingContext2D.prototype
  // The keyboard focus ring gives a reliable tap point within a moving animal.
  const stroke = proto.strokeRect
  proto.strokeRect = function (x, y, w, h) {
    stroke.call(this, x, y, w, h)
    if (!this.canvas.isConnected) return
    const rect = this.canvas.getBoundingClientRect()
    const center = this.getTransform().transformPoint({ x: x + w / 2, y: y + h / 2 })
    window.focusCenter = {
      x: rect.left + (center.x * rect.width) / this.canvas.width,
      y: rect.top + (center.y * rect.height) / this.canvas.height,
    }
  }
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
  await tap(page, await label(page, name))
}
async function tap(page, { x, y }) {
  if (page.viewportSize().width < 600) await page.touchscreen.tap(x, y)
  else await page.mouse.click(x, y)
  // Wait for the new panel before reading labels again.
  await nextPaint(page)
}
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

async function canvas(width, height, locale = 'en-US') {
  const context = await browser.newContext({
    viewport: { width, height },
    locale,
    deviceScaleFactor: 1.5,
    reducedMotion: 'no-preference',
    isMobile: width < 600,
    hasTouch: width < 600,
  })
  await context.addInitScript(observePaint)
  // Capture draft URLs only. No pop-up, account, clipboard or remote requests.
  await context.addInitScript(() => {
    window.open = (url) => {
      window.draft = url
    }
  })
  const page = await context.newPage()
  pages.push(page)
  page.on('pageerror', (e) => errors.push(e))
  page.setDefaultTimeout(12000)
  await context.route('**/*', (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const asset =
      /^\/(?:|mcp|@[a-zA-Z0-9-]+|[a-zA-Z0-9_.-]+\.js|capi\/(?:sumi|vela|yuzu)\.js|creators\.json|viewer\.html|feed\/(?:creator_suhan1996|creator_zoo-(?:sumi|vela|yuzu)|library)\.xml)$/
    if (
      url.origin !== base ||
      request.method() !== 'GET' ||
      (url.pathname.startsWith('/feed/') && (url.search || request.headers().cookie)) ||
      request.headers().authorization ||
      !asset.test(url.pathname)
    ) {
      forbidden.push(request.method() + ' ' + url.pathname)
      return route.abort()
    }
    reads.add(url.pathname)
    return route.continue()
  })
  return page
}

async function home(page, names = ['Capybara', 'Milo']) {
  await page.mouse.move(1, 1)
  await page.waitForFunction(
    (expected) => {
      const description = document.querySelector('canvas')?.getAttribute('aria-label') || ''
      if (!/ \(yours\)|（你的动物）/.test(description)) return false
      const animals = description.replace(/ \(yours\)|（你的动物）/, '').split(', ')
      return animals.sort().join() === expected && window.paintedText?.length === 1
    },
    [...names].sort().join(),
  )
  await surface(page)
  const zh = (await page.locator('html').getAttribute('lang')) === 'zh'
  assert.deepEqual(
    await page.evaluate(() => window.paintedText.map((item) => item.text).sort()),
    zh ? ['设置'] : ['Settings'],
    'Animal names stay hidden on the idle canvas',
  )
}

async function openSettings(page) {
  const { text } = await label(page, /^(Settings|设置)$/)
  const entries =
    text === 'Settings'
      ? ['Library', 'My character', 'Language', 'ChatGPT setup']
      : ['动物库', '我的动物', '语言', '连接 ChatGPT']
  const before = await page.evaluate(() => window.paintedText.map((item) => item.text))
  for (const item of entries) assert.ok(!before.includes(item), 'Settings item visible before opening: ' + item)
  await click(page, text)
  for (const item of entries) await label(page, item)
  // Wait for the moving rows to reach their resting positions.
  await page.waitForFunction((name) => {
    const row = window.paintedText.find((item) => item.text === name)
    const left = innerWidth < 680 ? 0 : innerWidth - Math.min(innerWidth * 0.58, 476)
    return row && row.x < left + (innerWidth < 680 ? 57 : 67)
  }, entries[0])
}

async function openLibrary(page) {
  await openSettings(page)
  await click(page, /^(Library|动物库)$/)
  const labels = await page.evaluate(() => window.paintedText.map((item) => item.text))
  for (const action of ['Import .js', '导入 .js', 'p5.js gallery', 'p5.js 画廊'])
    assert.ok(!labels.includes(action), 'Library should hide ' + action)
}

async function settingsLink(page, item, query) {
  await openSettings(page)
  const { x, y } = await label(page, item)
  await Promise.all([
    page.waitForURL(base + '/viewer.html?' + query),
    page.viewportSize().width < 600 ? page.touchscreen.tap(x, y) : page.mouse.click(x, y),
  ])
}

async function focusPet(page, name) {
  await label(page, /^(Settings|设置)$/)
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press('Tab')
    await nextPaint(page)
    if ((await page.locator('canvas').getAttribute('aria-label')) !== name) continue
    const text = await label(page, name)
    const center = await page.evaluate(() => window.focusCenter)
    assert.ok(center && center.y < text.y, 'Animal focus ring is above its label')
    return { center, text }
  }
  assert.fail('Animal not reachable with Tab: ' + name)
}

async function openPet(page, name) {
  const { center } = await focusPet(page, name)
  await tap(page, center)
}

async function singleAdoptionChoice(page) {
  const text = await page.evaluate(() => window.paintedText.map((item) => item.text).join('\n'))
  assert.doesNotMatch(text, /\b(?:follow|following|subscribe|unsubscribe)\b|订阅/i)
}

async function start(width, height, screenshot) {
  const page = await canvas(width, height)
  await page.goto(base + '/viewer.html')
  await home(page)
  await photo(page, screenshot)
  const { center } = await focusPet(page, 'Capybara')
  await page.keyboard.press('Escape')
  await home(page)
  if (width >= 600) {
    await page.mouse.move(center.x, center.y)
    await label(page, 'Capybara')
    assert.ok(await page.evaluate(() => window.paintedText.every((item) => item.text !== 'Milo')))
    await home(page)
  }
  // Open the animal directly from an idle field, including by touch.
  await tap(page, center)
  for (const item of ['by', 'Han Su', 'Feed', 'Remove from Zoo']) await label(page, item)
  await singleAdoptionChoice(page)
  const labels = await page.evaluate(() => window.paintedText.map((item) => item.text))
  for (const action of ['Appearance', 'Name', 'Save', 'Ability', 'Local ability', 'Share link', 'Publish'])
    assert.ok(!labels.includes(action), 'readers must not see ' + action)
  await surface(page)
  if (width < 600) {
    await click(page, '•••')
    await click(page, 'MCP')
    await label(page, 'Copy MCP link')
    const text = await page.evaluate(() => window.paintedText.map((p) => p.text).join(''))
    assert.ok(text.includes('/mcp'), text)
    assert.doesNotMatch(text, /Webhook|Disconnect apps/)
  }
  return page
}

async function readopt(a, b) {
  await click(a, 'Remove from Zoo')
  await label(a, 'Adopt')
  await singleAdoptionChoice(a)
  await a.keyboard.press('Escape')
  await home(a, ['Milo'])
  await a.reload()
  await home(a, ['Milo'])
  await b.reload()
  await home(b)
  await openLibrary(a)
  await click(a, 'Capybara')
  await click(a, 'Adopt')
  await label(a, 'Remove from Zoo')
  await label(a, 'Feed')
  await a.reload()
  await home(a)
}

async function appearance(page, screenshot) {
  await openPet(page, 'Milo')
  await label(page, 'by you')
  await label(page, 'Share link')
  const menu = await page.evaluate(() => window.paintedText.map((p) => p.text))
  for (const old of [
    'Talk',
    'Unpublish',
    'Copy subscription link',
    'Login',
    'Publish',
    'MCP',
    'Export .js',
    'Library',
  ])
    assert.ok(!menu.includes(old))
  if (screenshot === 'appearance') await photo(page, 'menu')
  await click(page, 'Appearance')
  await label(page, 'Cat')
  await label(page, 'Save')
  await photo(page, screenshot)
}

async function publication(a, b) {
  await appearance(b, 'appearance-mobile')
  // The twelve icon-only options also expose their names for keyboard users.
  const canvas = b.locator('canvas:visible')
  for (const name of ['Name', ...Object.values(species).map((entry) => entry[2])]) {
    await b.keyboard.press('Tab')
    await nextPaint(b)
    assert.equal(await canvas.getAttribute('aria-label'), name)
  }
  await b.keyboard.press('Enter')
  await label(b, 'Axolotl')
  await click(b, 'Save')
  await home(b)
  await b.reload()
  await home(b)
  await openPet(b, 'Milo')
  await click(b, 'Appearance')
  await label(b, 'Axolotl')
  await appearance(a, 'appearance')
  await click(a, 'Name')
  await a.getByLabel('Name', { exact: true }).fill('Capybara')
  await click(a, 'Save')
  await label(a, 'This name belongs to the creator.')
  await click(a, 'Name')
  await a.getByLabel('Name', { exact: true }).fill('Maru')
  await click(a, 'Save')
  await home(a, ['Capybara', 'Maru'])
  await a.reload()
  await home(a, ['Capybara', 'Maru'])
  await openPet(a, 'Maru')
  await label(a, 'by you')
  await click(a, 'Appearance')
  await label(a, 'Cat')
  await a.keyboard.press('Escape')
  await click(a, '•••')
  await label(a, 'Turn sound on')
  await click(a, 'Publish')
  await label(a, 'GitHub username')
  await label(a, 'Review')
  await photo(a, 'publish')
  const fill = async (field, text) => {
    await click(a, field)
    await a.getByLabel(field, { exact: true }).fill(text)
  }
  await fill('GitHub username', 'zoo-demo')
  await fill('Display name', 'Zoo Demo')
  await fill('Link label 1', 'Portfolio')
  await fill('URL 1', 'https://example.org/art')
  await click(a, 'Review')
  await label(a, 'Open GitHub draft')
  await label(a, 'Maru')
  await photo(a, 'review')
  await click(a, 'Open GitHub draft')
  const draft = new URL(await a.evaluate(() => window.draft))
  assert.equal(draft.origin, 'https://github.com')
  assert.equal(draft.pathname, '/Privoce/zoo/new/main/animals')
  assert.equal(draft.searchParams.get('filename'), 'zoo-demo.json')
  const raw = draft.searchParams.get('value')
  assert.doesNotMatch(raw, /zoo_(web|mcp|hook)_/)
  const { animal, author } = validateCreator(JSON.parse(raw), 'zoo-demo')
  assert.deepEqual(animal, { ...starterAnimal, name: 'Maru' })
  assert.equal(author.name, 'Zoo Demo')
  assert.deepEqual(author.links, [{ title: 'Portfolio', url: 'https://example.org/art' }])
}

async function mockClipboard(page) {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (v) => {
          window.copied = v
        },
      },
    }),
  )
}

async function landing(width, height, name) {
  const page = await canvas(width, height)
  await mockClipboard(page)
  await page.goto(base)
  const url = 'https://zoo-mcp-library.vercel.app/mcp'
  await label(page, url)
  assert.ok(await page.evaluate(() => window.paintedText.every((t) => !['Milo', 'Capybara'].includes(t.text))))
  await surface(page)
  await photo(page, name)
  await click(page, url)
  await label(page, 'Copied')
  assert.equal(await page.evaluate(() => window.copied), url)
  await click(page, 'Copy for ChatGPT')
  await label(page, 'Paste into ChatGPT')
  const message = await page.evaluate(() => window.copied)
  assert.ok(message.includes(url) && message.includes('built-in browser'))
  await page.goto(base + '/mcp')
  assert.equal(page.url(), base + '/viewer.html')
  await home(page)
  await page.goto(base)
  await settingsLink(page, 'Library', 'library')
  for (const name of ['Capybara', 'Sumi', 'Vela', 'Yuzu']) await label(page, name)
  await surface(page)
  await photo(page, 'library-' + width)
  await page.goto(base)
  await settingsLink(page, 'ChatGPT setup', 'chatgpt')
  await label(page, 'Copy link & open Plugins')
  await photo(page, 'chatgpt-setup-' + width)
  await click(page, 'Copy link & open Plugins')
  await label(page, 'Copied')
  assert.equal(await page.evaluate(() => window.copied), url)
  assert.equal(await page.evaluate(() => window.draft), 'https://chatgpt.com/plugins')
  await click(page, 'Play in this browser')
  await home(page)
  assert.equal(new URL(page.url()).search, '')
}

async function languages() {
  const page = await canvas(390, 844, 'zh-CN')
  await mockClipboard(page)
  const check = async (locale, text, saved) => {
    await label(page, text)
    assert.equal(await page.locator('html').getAttribute('lang'), locale)
    assert.equal(await page.evaluate(() => localStorage.getItem('zoo:language')), saved)
    await surface(page)
  }
  const switchTo = async (text) => {
    await openSettings(page)
    await click(page, /^(Language|语言)$/)
    await click(page, text)
    await label(page, text === 'English' ? 'Language' : '语言')
    await page.keyboard.press('Escape')
    await label(page, text === 'English' ? 'My character' : '我的动物')
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => !window.paintedText.some((item) => /^(Library|动物库)$/.test(item.text)))
  }

  const emptyYuzuFeed = async (zh) => {
    const copy = zh ? '复制动态链接' : 'Copy feed link'
    await click(page, zh ? '动态' : 'Feed')
    await label(page, zh ? 'Yuzu 的动态' : 'Yuzu’s Feed')
    await label(page, zh ? 'Yuzu 暂时没有新动态。' : 'No news from Yuzu yet.')
    const text = await page.evaluate(() => window.paintedText.map((t) => t.text))
    assert.ok(!text.includes(copy))
    assert.doesNotMatch(text.join('\n'), /RSS/i)
    await photo(page, zh ? 'feed-yuzu-zh' : 'feed-yuzu-en')
    await page.keyboard.press('Escape')
    await click(page, '•••')
    await click(page, copy)
    assert.equal(await page.evaluate(() => window.copied), base + '/feed/creator_zoo-yuzu.xml')
  }

  await page.goto(base)
  await check('zh', '粘贴到 Codex', null)
  await photo(page, 'locale-home-zh')
  await switchTo('English')
  await check('en', 'Paste into Codex', 'en')
  await page.goto(base + '/@zoo-yuzu')
  await check('en', 'Han Su', 'en')
  await switchTo('中文')
  await check('zh', 'Han Su', null)
  await photo(page, 'locale-profile-zh')
  await page.goto(base + '/viewer.html')
  await check('zh', '设置', null)
  await openLibrary(page)
  await click(page, 'Yuzu')
  await label(page, '作者')
  await singleAdoptionChoice(page)
  await label(page, 'Han Su')
  await click(page, '领养')
  await label(page, '取消领养')
  await singleAdoptionChoice(page)
  await photo(page, 'locale-yuzu-zh')
  await emptyYuzuFeed(true)
  await page.keyboard.press('Escape')
  await nextPaint(page)
  await page.keyboard.press('Escape')
  await home(page, ['Capybara', 'Milo', 'Yuzu'])
  await switchTo('English')
  await check('en', 'Settings', 'en')
  await openPet(page, 'Yuzu')
  await label(page, 'Remove from Zoo')
  await emptyYuzuFeed(false)
  await click(page, '•••')
  await click(page, 'Local ability')
  await label(page, 'I found something to share.')
  await page.goto(base + '/viewer.html')
  await switchTo('中文')
  await check('zh', '设置', null)
  await openPet(page, 'Yuzu')
  await click(page, '•••')
  await click(page, '本地能力')
  await label(page, '我带来一条新发现。')
  await page.goto(base + '/viewer.html')
  await openSettings(page)
  await click(page, '我的动物')
  await click(page, '形象')
  await label(page, '猫')
  await label(page, '保存')
  await photo(page, 'locale-appearance-zh')

  // A name can itself be a translated species label. Keep the two independent.
  const name = '兔子'
  await click(page, '名字')
  await page.getByLabel('名字', { exact: true }).fill(name)
  await click(page, '保存')
  await home(page, ['Capybara', name, 'Yuzu'])
  await switchTo('English')
  await check('en', 'Settings', 'en')
  await openPet(page, name)
  await label(page, 'by you')
  await label(page, name)
  await click(page, 'Appearance')
  await label(page, 'Cat')
  await click(page, 'Name')
  assert.equal(await page.getByLabel('Name', { exact: true }).inputValue(), name)
  await page.goto(base + '/viewer.html')
  await switchTo('中文')
  await check('zh', '设置', null)
  await home(page, ['Capybara', name, 'Yuzu'])
}

async function creatorPage() {
  const page = await canvas(390, 844)
  await page.goto(base + '/@' + founder.author.handle)
  await label(page, 'Han Su')
  await label(page, 'Capybara')
  if (founder.author.email) await label(page, founder.author.email)
  for (const link of founder.author.links) await label(page, link.title)
  await surface(page)
  await photo(page, 'creator-mobile')
  await settingsLink(page, 'My character', 'mine')
  await label(page, 'Appearance')
  await label(page, 'Milo')
  await page.keyboard.press('Escape')
  await home(page)
  assert.equal(new URL(page.url()).search, '')
  await page.goto(base + '/@' + founder.author.handle)
  await label(page, 'Han Su')
  await page.setViewportSize({ width: 1366, height: 832 })
  await nextPaint(page)
  await label(page, 'Meet Capybara in Zoo')
  await surface(page)
  await photo(page, 'creator')
  const meet = await label(page, 'Meet Capybara in Zoo')
  await page.mouse.click(meet.x, meet.y)
  await label(page, 'Remove from Zoo')
  await label(page, 'Han Su')
  assert.equal(new URL(page.url()).hash, '#creator=' + founder.author.handle)
  await page.goto(base + '/viewer.html#creator=zoo-yuzu')
  await label(page, 'Adopt')
  assert.equal(new URL(page.url()).hash, '#creator=zoo-yuzu')
  await page.reload()
  await label(page, 'Adopt')
  await label(page, 'Han Su')
}

async function emptyFeeds() {
  const page = await canvas(390, 844)
  await page.goto(base + '/viewer.html')
  await home(page)
  await openPet(page, 'Capybara')
  await click(page, 'Feed')
  await label(page, 'Capybara’s Feed')
  await label(page, 'No news from Capybara yet.')
  await photo(page, 'empty-feed')
  await page.keyboard.press('Escape')
  await label(page, 'Remove from Zoo')
  await page.keyboard.press('Escape')
  await home(page)
  await openPet(page, 'Milo')
  await click(page, '•••')
  await click(page, 'Zoo Feed')
  await label(page, 'No news from your animals yet.')
  await page.route('**/feed/creator_suhan1996.xml', (route) => route.fulfill({ status: 503, body: '' }))
  await page.reload()
  await home(page)
  await openPet(page, 'Capybara')
  await click(page, 'Feed')
  await label(page, 'Could not refresh the feed.')
}

async function readNewsletter() {
  const page = await canvas(360, 720)
  await page.clock.install()
  const posts = Array.from({ length: 12 }, (_, index) => ({
    id: index + 1,
    title: 'Studio ' + (index + 1),
    url: 'https://example.org/reading-' + (index + 1),
    category: 'news',
    publishedAt: new Date(Date.UTC(2026, 0, 1, index)).toISOString(),
  }))
  const feed = () =>
    rss(creatorFeed({ ...founder.animal, id: 'creator_suhan1996', author: founder.author, posts }, base))
  await page.route('**/feed/creator_suhan1996.xml', (r) =>
    r.fulfill({ body: feed(), contentType: 'application/rss+xml' }),
  )
  let attempts = 0
  await page.route('https://example.org/reading-1', (r) => {
    if (++attempts === 1) return r.abort()
    return r.fulfill({
      contentType: 'text/html',
      headers: { 'access-control-allow-origin': base },
      body: '<title>Local preview</title><p>This text is a local fixture for the preview.</p>',
    })
  })
  await page.goto(base + '/viewer.html')
  await home(page)
  await openPet(page, 'Milo')
  await click(page, '•••')
  await click(page, 'Zoo Feed')
  await label(page, 'Studio 12')
  await page.mouse.move(160, 360)
  await page.mouse.wheel(0, 1700)
  await click(page, 'More')
  await page.mouse.wheel(0, 700)
  const row = await label(page, 'Studio 1')
  await click(page, 'Studio 1')
  await label(page, 'Load preview')
  assert.equal(attempts, 0)
  await click(page, 'Load preview')
  await label(page, 'Preview unavailable.')
  await click(page, 'Retry preview')
  await label(page, 'Local preview')
  assert.equal(attempts, 2)
  await page.keyboard.press('Escape')
  await label(page, 'Studio 2')
  const restored = await label(page, 'Local preview')
  assert.ok(Math.abs(restored.y - row.y) < 4, 'Expected reading position ' + row.y + ', got ' + restored.y)

  // Keep the same RSS GUID but change the destination while its detail is open.
  // No preview of the replacement is allowed without a new click.
  await page.route('https://example.org/reading-2', (route) =>
    route.fulfill({
      contentType: 'text/plain',
      headers: { 'access-control-allow-origin': base },
      body: 'A short note about drawing with a clock.',
    }),
  )
  await click(page, 'Studio 2')
  await click(page, 'Load preview')
  await label(page, /A short note/)
  posts[1].url = 'https://example.org/changed'
  await page.clock.fastForward(301000)
  await label(page, 'Load preview')
  await click(page, 'Summarize pasted text')
  posts[1].url = 'https://example.org/revised'
  await page.clock.fastForward(301000)
  await label(page, /The link changed/)
  await page.keyboard.press('Escape')
  await label(page, 'Load preview')
  posts.splice(1, 1)
  await page.clock.fastForward(301000)
  await label(page, 'This link is no longer in the feed.')
  await page.keyboard.press('Escape')
  await label(page, 'Local preview')
}

async function pollingAcrossReadoption() {
  const page = await canvas(390, 844)
  await page.clock.install()
  const id = 'creator_suhan1996'
  let count = 0
  let stale = false
  const feed = () =>
    rss(
      creatorFeed(
        {
          ...founder.animal,
          id,
          author: founder.author,
          posts: stale
            ? []
            : [
                {
                  id: 1,
                  publishedAt: '2026-12-01T10:00:00Z',
                  title: 'Edition ' + count,
                  url: 'https://example.org/1',
                  category: 'web',
                },
              ],
        },
        base,
      ),
    )
  await page.route('**/feed/' + id + '.xml', (route) => {
    count++
    return route.fulfill({
      contentType: 'application/rss+xml',
      headers: stale ? { 'x-zoo-feed': 'stale' } : {},
      body: feed(),
    })
  })
  await page.goto(base + '/viewer.html')
  await home(page)
  await openPet(page, 'Capybara')
  await click(page, 'Feed')
  await label(page, 'Edition 1')
  await page.keyboard.press('Escape')
  await click(page, 'Remove from Zoo')
  await label(page, 'Adopt')
  await page.keyboard.press('Escape')
  await home(page, ['Milo'])
  await page.clock.fastForward(315000)
  await nextPaint(page)
  assert.equal(count, 1, 'removing an animal stops RSS polling')
  await openLibrary(page)
  await click(page, 'Capybara')
  await click(page, 'Adopt')
  await click(page, 'Feed')
  await label(page, 'Edition 2')
  await page.clock.fastForward(288000)
  await nextPaint(page)
  assert.equal(count, 2)
  await page.clock.fastForward(15000)
  await label(page, 'Edition 3')
  stale = true
  await page.clock.fastForward(301000)
  await label(page, 'Could not refresh. Showing saved posts.')
  await label(page, 'Edition 3')
  stale = false
  await page.clock.fastForward(301000)
  await label(page, 'Edition 5')
  assert.equal(count, 5)
}

async function narrowKeyboard() {
  const page = await canvas(320, 568)
  await page.goto(base + '/viewer.html')
  await home(page)
  const field = page.locator('canvas')
  assert.match(await field.getAttribute('aria-label'), /Milo \(yours\)/)
  await openSettings(page)
  await tap(page, { x: 288, y: 39 })
  await home(page)
  await openSettings(page)
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => window.paintedText.length === 1)
  assert.equal(await field.getAttribute('aria-label'), 'Settings')
  assert.deepEqual(await page.evaluate(() => window.paintedText.map((t) => t.text)), ['Settings'])
  for (const target of ['Milo', 'Capybara', 'Settings', 'Milo']) {
    await page.keyboard.press('Tab')
    await nextPaint(page)
    assert.equal(await field.getAttribute('aria-label'), target)
  }
  await page.keyboard.press('Shift+Tab')
  await nextPaint(page)
  await page.keyboard.press('Enter')
  await label(page, 'My character')
  await page.keyboard.press('ArrowDown')
  await nextPaint(page)
  assert.equal(await field.getAttribute('aria-label'), 'Library')
  await page.keyboard.press('Tab')
  await nextPaint(page)
  assert.equal(await field.getAttribute('aria-label'), 'My character')
  await page.keyboard.press('Enter')
  await label(page, 'Appearance')
  await page.keyboard.press('Escape')
  await home(page)
  await openPet(page, 'Milo')
  await page.keyboard.press('Shift+Tab')
  await nextPaint(page)
  await page.keyboard.press('Shift+Tab')
  await nextPaint(page)
  assert.equal(await field.getAttribute('aria-label'), 'More')
  await page.keyboard.press('Enter')
  await label(page, 'Publish')
  await page.keyboard.press('Tab')
  await nextPaint(page)
  assert.equal(await field.getAttribute('aria-label'), 'Zoo Feed')
  assert.ok(await page.evaluate(() => window.paintedText.every((t) => t.text !== 'Library')))
  await click(page, 'Publish')
  await label(page, 'Publish to GitHub')
  for (const target of [
    'GitHub username',
    'Display name',
    'Bio',
    'Public email · optional',
    'Link label 1',
    'URL 1',
    'Add link',
    'Review',
  ]) {
    await page.keyboard.press('Tab')
    await nextPaint(page)
    assert.equal(await field.getAttribute('aria-label'), target)
  }
  const review = await label(page, 'Review')
  assert.ok(review.y < 568 && review.y > 78)
  await page.keyboard.press('Escape')
  await click(page, 'Share link')
  await click(page, 'GitHub username')
  await page.getByRole('textbox', { name: 'GitHub username' }).fill('zoo-demo')
  await page.keyboard.press('Tab')
  await nextPaint(page)
  assert.equal(await page.locator('input:focus').getAttribute('aria-label'), 'URL')
  await page.keyboard.press('Shift+Tab')
  assert.equal(await page.locator('input:focus').getAttribute('aria-label'), 'GitHub username')
}

async function designDraft() {
  const page = await canvas(390, 844)
  const viewer = base + '/viewer.html'
  const preview = viewer + '#design=1&name=Pip&species=fox&color=91d9bd'
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('zoo:local:v1')))
  await page.goto(preview)
  await label(page, 'My character')
  await label(page, 'Pip')
  await label(page, 'Save')
  await surface(page)
  await photo(page, 'chat-design-mobile')
  const initial = await stored()
  assert.deepEqual(initial.pet, starterAnimal)
  assert.equal(page.url(), viewer, 'The preview fragment is consumed on arrival')
  await page.keyboard.press('Escape')
  await home(page)
  assert.deepEqual(await stored(), initial)

  await page.goto(preview)
  await label(page, 'Pip')
  await click(page, 'Save')
  await home(page, ['Capybara', 'Pip'])
  const pet = { name: 'Pip', species: 'fox', color: '#91d9bd' }
  assert.deepEqual(await stored(), { ...initial, pet })
  assert.equal(page.url(), viewer)
  await page.reload()
  await home(page, ['Capybara', 'Pip'])

  // A follow-up chat edit can recolor the saved fox without resending its species or name.
  await page.goto(viewer + '#design=1&color=be91d9')
  await label(page, 'Pip')
  assert.deepEqual((await stored()).pet, pet)
  await click(page, 'Save')
  await home(page, ['Capybara', 'Pip'])
  assert.deepEqual(await stored(), { ...initial, pet: { ...pet, color: '#be91d9' } })
  assert.equal(page.url(), viewer)
}

async function drawerPages() {
  for (const [width, height] of [
    [1280, 780],
    [375, 710],
  ]) {
    const page = await canvas(width, height)
    await mockClipboard(page)
    await page.goto(base)
    const firstCanvas = await page.locator('canvas').elementHandle()
    await openSettings(page)
    await photo(page, 'settings-' + width)
    const left = width < 680 ? 0 : width - 476
    const x = left + (width < 680 ? 31 : 41)
    const y = width < 680 ? 39 : 46
    for (const [row, inside] of [
      ['Library', 'Yuzu'],
      ['My character', 'Appearance'],
      ['Language', 'English'],
      ['ChatGPT setup', 'Copy link & open Plugins'],
    ]) {
      await click(page, row)
      await label(page, inside)
      if (row === 'My character') {
        await click(page, 'Appearance')
        await click(page, 'Copy for ChatGPT')
        assert.match(await page.evaluate(() => window.copied), /#design=1&species=fox/)
        await tap(page, { x, y })
        await label(page, inside)
      }
      if (row === 'Language') await photo(page, 'language-' + width)
      await tap(page, { x, y })
      await label(page, 'Settings')
      await label(page, 'My character')
      assert.equal(await firstCanvas.evaluate((el) => el === document.querySelector('canvas')), true)
    }
    await tap(page, { x: width - (width < 680 ? 33 : 43), y })
    await home(page)
  }
}

async function staleAppearance() {
  const first = await canvas(390, 844)
  const second = await first.context().newPage()
  await first.goto(base + '/viewer.html')
  await home(first)
  await openPet(first, 'Milo')
  await click(first, 'Appearance')
  await second.goto(base + '/viewer.html')
  await openPet(second, 'Milo')
  await click(second, 'Appearance')
  await click(second, 'Name')
  await second.getByLabel('Name', { exact: true }).fill('Echo')
  await click(second, 'Save')
  await home(second, ['Capybara', 'Echo'])
  await first.bringToFront()
  await click(first, 'Save')
  await label(first, /Animal changed/)
  await first.reload()
  await home(first, ['Capybara', 'Echo'])
}

async function dragPet(page, name, x, y) {
  const { center } = await focusPet(page, name)
  const cursor = () => page.locator('canvas').evaluate((el) => el.style.cursor)
  await page.mouse.move(center.x, center.y)
  await nextPaint(page)
  assert.equal(await cursor(), 'grab', name)
  await page.mouse.down()
  await page.mouse.move(x, y, { steps: 16 })
  await nextPaint(page)
  assert.equal(await cursor(), 'grabbing', name)
  await page.mouse.up()
  await page.mouse.move(1, 1)
  await nextPaint(page)
}

async function dragNearCorner() {
  const page = await canvas(320, 568)
  await page.goto(base + '/viewer.html')
  await home(page)
  const inCorner = ({ x, y }) => x >= 58 && x < 120 && y >= 120 && y < 200
  await dragPet(page, 'Milo', 20, 50)
  assert.ok(inCorner((await focusPet(page, 'Milo')).center))
  await dragPet(page, 'Capybara', 20, 50)
  const { center: corner } = await focusPet(page, 'Capybara')
  assert.ok(inCorner(corner), 'The last animal dropped gets the corner')
  await focusPet(page, 'Milo')
  await page.waitForFunction(
    ({ x, y }) => Math.hypot(window.focusCenter.x - x, window.focusCenter.y - y) > 130,
    corner,
  )

  // Moving a visitor leaves its profile and adoption unchanged.
  await openPet(page, 'Capybara')
  await label(page, 'Han Su')
  await label(page, 'Remove from Zoo')
  assert.ok(await page.evaluate(() => window.paintedText.every((p) => p.text !== 'Appearance')))
  await page.keyboard.press('Escape')
  await home(page)
  assert.ok(inCorner((await focusPet(page, 'Capybara')).center))
}

async function exchangeSketch() {
  const author = await canvas(390, 844)
  await author.goto(base + '/viewer.html')
  await openPet(author, 'Milo')
  await click(author, 'Appearance')
  await click(author, 'Name')
  await author.getByLabel('Name', { exact: true }).fill('青柠')
  await click(author, 'Save')
  await openPet(author, '青柠')
  const download = author.waitForEvent('download')
  await click(author, '•••')
  await click(author, 'Export .js')
  const sketch = readFileSync(await (await download).path(), 'utf8')
  const reader = await canvas(390, 844)
  await reader.goto(base + '/viewer.html')
  async function receive(source) {
    await openLibrary(reader)
    await reader.locator('canvas').evaluate((canvas, source) => {
      const dataTransfer = new DataTransfer()
      dataTransfer.items.add(new File([source], 'sketch.js', { type: 'text/javascript' }))
      canvas.dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true, cancelable: true }))
    }, source)
  }
  for (let i = 0; i < 2; i++) {
    await receive(sketch + '\nwindow.executedImportedScript = true')
    await home(reader, ['Capybara', 'Milo', '青柠'])
    assert.equal(await reader.evaluate(() => window.executedImportedScript), undefined)
    await reader.reload()
    await home(reader, ['Capybara', 'Milo', '青柠'])
  }
  await dragPet(reader, '青柠', 250, 225)
  assert.ok((await focusPet(reader, '青柠')).center.y < 270)
  await openPet(reader, '青柠')
  await label(reader, 'Author unknown')
  await click(reader, 'Remove')
  await home(reader)
  await receive(readFileSync('examples/characters/yuzu.js', 'utf8'))
  await home(reader, ['Capybara', 'Milo', 'Yuzu'])
  await openPet(reader, 'Yuzu')
  await click(reader, 'Han Su')
  assert.equal(await reader.evaluate(() => window.draft), base + '/@zoo-yuzu')
  await click(reader, 'Remove')
  await home(reader)
  await receive('function setup() {}')
  await label(reader, 'Choose a sketch.js exported by Zoo.')
}

async function adoption() {
  const a = await canvas(1260, 840)
  const b = await canvas(375, 812)
  await a.goto(base + '/viewer.html?library')
  await b.goto(base + '/viewer.html')
  await home(b)
  await openLibrary(b)
  for (const page of [a, b]) {
    for (const name of ['Capybara', 'Yuzu', 'Sumi', 'Vela']) await label(page, name)
    await surface(page)
    await label(page, 'Adopted')
    await singleAdoptionChoice(page)
    const initial = await page.evaluate(() => window.paintedText.filter((t) => t.text === 'Adopted').length)
    assert.equal(initial, 1, 'only the founder starts adopted')
  }
  // The action at the end of a library row adopts without opening a profile.
  const yuzu = await label(a, 'Yuzu')
  const adopt = await a.evaluate(
    (y) => window.paintedText.find((t) => t.text === 'Adopt' && Math.abs(t.y - y) < 25),
    yuzu.y,
  )
  await a.mouse.click(adopt.x, adopt.y)
  await a.waitForFunction(
    (row) => window.paintedText.some((t) => t.text === 'Adopted' && Math.abs(t.y - row) < 25),
    yuzu.y,
  )
  await photo(a, 'library-adopted')
  await a.keyboard.press('Escape')
  await home(a, ['Capybara', 'Milo', 'Yuzu'])
  await a.reload()
  await home(a, ['Capybara', 'Milo', 'Yuzu'])
  await click(b, 'Vela')
  await singleAdoptionChoice(b)
  await click(b, 'Adopt')
  await label(b, 'Remove from Zoo')
  for (let i = 0; i < 2; i++) {
    await b.keyboard.press('Escape')
    await nextPaint(b)
  }
  await home(b, ['Capybara', 'Milo', 'Vela'])
  await b.reload()
  await home(b, ['Capybara', 'Milo', 'Vela'])
  await dragPet(b, 'Vela', 240, 235)
  assert.ok((await focusPet(b, 'Vela')).center.y < 280)
  // Previews cannot duplicate an adopted resident. A second adoption survives leaving the gallery.
  await a.goto(base + '/viewer.html?gallery')
  await home(a, ['Capybara', 'Milo', 'Sumi', 'Vela', 'Yuzu'])
  await openPet(a, 'Sumi')
  await click(a, 'Adopt')
  await label(a, 'Remove from Zoo')
  await a.keyboard.press('Escape')
  await home(a, ['Capybara', 'Milo', 'Sumi', 'Vela', 'Yuzu'])
  await openLibrary(a)
  await click(a, 'Leave gallery')
  await home(a, ['Capybara', 'Milo', 'Sumi', 'Yuzu'])
  await openPet(a, 'Yuzu')
  await click(a, 'Han Su')
  assert.equal(await a.evaluate(() => window.draft), base + '/@zoo-yuzu')
  await label(a, 'Feed')
  const visible = await a.evaluate(() => window.paintedText.map((item) => item.text))
  for (const action of ['Zoo', 'Export .js', 'Copy feed link', 'Copy MCP link', 'Unsubscribe', 'Local ability'])
    assert.ok(!visible.includes(action), 'secondary action visible: ' + action)
  await photo(a, 'portrait-yuzu')
  await click(a, '•••')
  await click(a, 'Feed')
  await label(a, 'Remove from Zoo')
  await click(a, '•••')
  for (const item of ['Export .js', 'Copy feed link', 'Copy MCP link', 'Local ability']) await label(a, item)
  await singleAdoptionChoice(a)
  await a.keyboard.press('Escape')
  await nextPaint(a)
  await click(a, 'Remove from Zoo')
  await label(a, 'Adopt')
  await singleAdoptionChoice(a)
  await a.keyboard.press('Escape')
  await home(a, ['Capybara', 'Milo', 'Sumi'])
  await a.reload()
  await home(a, ['Capybara', 'Milo', 'Sumi'])
  await home(b, ['Capybara', 'Milo', 'Vela'])
}

async function legacyAdoption() {
  const page = await canvas(390, 844)
  await page.addInitScript(() => {
    // This browser opted out of Capybara and previously followed only Yuzu's feed.
    if (localStorage.getItem('zoo:local:v1')) return
    localStorage.setItem(
      'zoo:local:v1',
      JSON.stringify({
        pet: { name: 'Pip', species: 'rabbit', color: '#aa33ff' },
        subscriptions: { 'creator_zoo-yuzu': 'follow' },
        imports: [],
      }),
    )
  })
  await page.goto(base + '/viewer.html')
  await home(page, ['Pip', 'Yuzu'])
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('zoo:local:v1')).subscriptions)
  assert.deepEqual(await stored(), { 'creator_zoo-yuzu': 'adopt' })
  await page.waitForFunction(() => localStorage.getItem('zoo:rss:creator_zoo-yuzu'))
  await openPet(page, 'Yuzu')
  await label(page, 'Feed')
  await click(page, '•••')
  await click(page, 'Local ability')
  await click(page, 'Enable here')
  await label(page, 'Disable here')
  await page.keyboard.press('Escape')
  await click(page, 'Remove from Zoo')
  await label(page, 'Adopt')
  assert.deepEqual(await stored(), {})
  assert.equal(await page.evaluate(() => localStorage.getItem('zoo:rss:creator_zoo-yuzu')), null)
  assert.ok(await page.evaluate(() => window.paintedText.every((t) => t.text !== 'Feed')))
  await page.reload()
  await home(page, ['Pip'])
  await openLibrary(page)
  await click(page, 'Yuzu')
  await click(page, 'Adopt')
  await label(page, 'Feed')
  await click(page, '•••')
  await click(page, 'Local ability')
  await label(page, 'Enable here')
}

async function lateArrival() {
  const page = await canvas(375, 812)
  const guest = {
    author: { handle: 'zoo-1234567890abcdee', name: 'River', links: [], bio: '' },
    animal: { name: 'Juniper', species: 'cat', color: '#71a2e0' },
  }
  let publish
  const gate = new Promise((resolve) => {
    publish = resolve
  })
  await page.route('**/feed/library.xml', async (r) => {
    await gate
    await r.fulfill({ contentType: 'application/rss+xml', body: directoryRss([founder, guest], base) })
  })
  await page.goto(base + '/viewer.html#creator=' + guest.author.handle)
  await home(page)
  publish()
  await label(page, 'Juniper')
  await label(page, 'River')
  await label(page, 'Adopt')
  await page.keyboard.press('Escape')
  await home(page)
  await openLibrary(page)
  await label(page, 'Juniper')
  await label(page, 'Library')
}

async function artists() {
  const page = await canvas(1280, 800)
  await page.goto(base + '/viewer.html?gallery')
  await home(page, ['Capybara', 'Milo', 'Sumi', 'Vela', 'Yuzu'])
  await photo(page, 'artists')
  await dragPet(page, 'Yuzu', 160, 620)
  const { center } = await focusPet(page, 'Yuzu')
  assert.ok(Math.hypot(center.x - 160, center.y - 620) < 65, 'Gallery sketches can be repositioned')
  async function exportExample(name) {
    await openPet(page, name)
    await label(page, 'Han Su')
    await click(page, '•••')
    const event = page.waitForEvent('download')
    await click(page, 'Export .js')
    const file = await event
    const filename = name.toLowerCase() + '.js'
    assert.equal(file.suggestedFilename(), filename)
    const code = readFileSync(await file.path(), 'utf8')
    assert.equal(code, readFileSync('examples/characters/' + filename, 'utf8'))
    await page.keyboard.press('Escape')
    await nextPaint(page)
    return code
  }
  await exportExample('Yuzu')
  const code = await exportExample('Sumi')
  await home(page, ['Capybara', 'Milo', 'Sumi', 'Vela', 'Yuzu'])
  await openLibrary(page)
  await click(page, 'Leave gallery')
  await home(page)
  const useFile = async () => {
    const chooser = page.waitForEvent('filechooser')
    await click(page, 'Use .js')
    await (await chooser).setFiles('examples/characters/sumi.js')
    await label(page, 'p5 sketch')
  }
  await openPet(page, 'Milo')
  await click(page, 'Appearance')
  await useFile()
  await page.keyboard.press('Escape')
  await label(page, 'Milo')
  await click(page, 'Appearance')
  await useFile()
  await click(page, 'Save')
  await home(page, ['Capybara', 'Sumi'])
  await page.reload()
  await home(page, ['Capybara', 'Sumi'])
  await openPet(page, 'Sumi')
  await label(page, 'Han Su')
  await click(page, '•••')
  const saved = page.waitForEvent('download')
  await click(page, 'Export .js')
  assert.equal(readFileSync(await (await saved).path(), 'utf8'), code)

  // A second reader discovers the artist in the directory then gets a
  // different piece through the same animal's RSS, without re-subscribing.
  const reader = await canvas(390, 844)
  await reader.clock.install()
  const [sumi] = await readAnimals(new Blob([code]))
  const [vela] = await readAnimals(new Blob([readFileSync('examples/characters/vela.js')]))
  const author = { handle: 'artist', name: 'Artist', links: [], bio: '' }
  let animal = sumi
  await reader.route('**/feed/library.xml', (r) =>
    r.fulfill({
      contentType: 'application/rss+xml',
      body: directoryRss([founder, { author, animal: sumi }], base),
    }),
  )
  await reader.route('**/feed/creator_artist.xml', (r) =>
    r.fulfill({
      contentType: 'application/rss+xml',
      body: rss(creatorFeed({ ...animal, id: 'creator_artist', author }, base)),
    }),
  )
  await reader.goto(base + '/viewer.html')
  await home(reader)
  await reader.waitForFunction(() => localStorage.getItem('zoo:directory')?.includes('"handle":"artist"'))
  await openLibrary(reader)
  await click(reader, 'Sumi')
  await label(reader, 'Artist')
  await click(reader, 'Adopt')
  await label(reader, 'Remove from Zoo')
  await reader.waitForFunction(() => localStorage.getItem('zoo:rss:creator_artist')?.includes('drawAnimal'))
  for (let k = 0; k < 2; k++) {
    await reader.keyboard.press('Escape')
    await nextPaint(reader)
  }
  await home(reader, ['Capybara', 'Milo', 'Sumi'])
  animal = vela
  await reader.clock.fastForward(301000)
  await home(reader, ['Capybara', 'Milo', 'Vela'])
  assert.equal(
    await reader.evaluate(() => JSON.parse(localStorage.getItem('zoo:rss:creator_artist')).animal.sketch),
    vela.sketch,
  )
}

try {
  assert.equal(founder.animal.name, 'Capybara')
  assert.equal(founder.animal.species, 'capybara')
  const desktop = await start(1440, 900, 'desktop')
  const mobile = await start(390, 844, 'mobile')
  await designDraft()
  await drawerPages()
  await readopt(desktop, mobile)
  await adoption()
  await legacyAdoption()
  await lateArrival()
  await publication(desktop, mobile)
  await landing(1440, 900, 'homepage')
  await landing(390, 844, 'homepage-mobile')
  await creatorPage()
  await languages()
  await emptyFeeds()
  await readNewsletter()
  await narrowKeyboard()
  await staleAppearance()
  await dragNearCorner()
  await exchangeSketch()
  await artists()
  await pollingAcrossReadoption()
  assert.deepEqual(errors, [])
  assert.deepEqual(forbidden, [])
  assert.ok(reads.has('/creators.json'))
  assert.ok(reads.has('/feed/creator_suhan1996.xml'))
  for (const page of pages) assert.deepEqual(await page.context().cookies(), [])
  console.log(
    'Passed personal and guest animals, independent adoption, directory updates, gallery, desktop, touch and publication.',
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
  console.error(errors, forbidden)
  throw err
} finally {
  await browser.close()
  zoo.close()
  server.close()
}

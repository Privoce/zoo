// Only a disposable local server is used. No player data or running Zoo is touched.
import { chromium } from 'playwright'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { mkdirSync, readFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { createZoo } from '../src/server.js'
import { creatorFeed, rss } from '../src/library.js'
import { readAnimals } from '../public/client.js'
import { species } from '../public/animals.js'
import { capiId, returnPrompt } from '../public/abilities.js'
import { designURL, setupPrompt } from '../public/design.js'
import { starterAnimal, starterChoices } from '../public/starter.js'
import { site, startURL } from '../public/origins.js'

mkdirSync('test-results', { recursive: true })
const browser = await chromium.launch({ channel: process.env.ZOO_BROWSER || 'chrome' })
const server = createServer().listen(0, '127.0.0.1')
await once(server, 'listening')
const base = 'http://127.0.0.1:' + server.address().port
const zoo = createZoo({ base })
server.on('request', zoo.app)
const founder = JSON.parse(readFileSync('animals/suhan1996.json', 'utf8'))
const publishLabel = 'Ready to publish?'
const shareLabel = 'Have something to share?'
const publishLabelZh = '想发布你的动物吗？'
const shareLabelZh = '有什么想分享的吗？'
const credits = [
  ['VoceSpace', 'https://vocespace.com/'],
  ['Open source', 'https://github.com/Privoce/zoo'],
]
const localNote = (zh) =>
  zh
    ? '你的 Zoo 代码由你自己的 AI 在本机运行，不由我们运行。'
    : 'Your Zoo code is run by your own AI locally, not by us.'
const animalTools = ['Copy feed link', 'Local ability', 'Export .js']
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
    const transform = this.getTransform()
    const center = transform.transformPoint({ x: x + w / 2, y: y + h / 2 })
    window.focusCenter = {
      x: rect.left + (center.x * rect.width) / this.canvas.width,
      y: rect.top + (center.y * rect.height) / this.canvas.height,
      width: (w * transform.a * rect.width) / this.canvas.width,
      height: (h * transform.d * rect.height) / this.canvas.height,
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
    const transform = this.getTransform()
    const center = transform.transformPoint({
      x: x + (bounds.actualBoundingBoxRight - bounds.actualBoundingBoxLeft) / 2,
      y: y + (bounds.actualBoundingBoxDescent - bounds.actualBoundingBoxAscent) / 2,
    })
    const px = rect.left + (center.x * rect.width) / canvas.width
    const py = rect.top + (center.y * rect.height) / canvas.height
    if (px >= 0 && px < innerWidth && py >= 0 && py < innerHeight) {
      const w =
        ((bounds.actualBoundingBoxLeft + bounds.actualBoundingBoxRight) * transform.a * rect.width) / canvas.width
      const h =
        ((bounds.actualBoundingBoxAscent + bounds.actualBoundingBoxDescent) * transform.d * rect.height) /
        canvas.height
      frame.push({ text: String(text), x: px, y: py, w, h })
    }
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
      /^\/(?:|start|mcp|api\/catalog\.json|@[a-zA-Z0-9-]+|[a-zA-Z0-9_.-]+\.js|capi\/(?:milo|vela|yuzu)\.js|Zoo\.html|viewer\.html|preview\.html)$/
    if (
      url.origin !== base ||
      request.method() !== 'GET' ||
      (url.pathname === '/api/catalog.json' &&
        (url.search || request.headers().cookie || request.headers().referer)) ||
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
      ? ['Adopt an animal', 'My character', 'Zoo Feed', 'Share Zoo', 'Save Zoo']
      : ['领养动物', '我的动物', '动物园动态', '分享 Zoo', '保存动物园']
  const before = await page.evaluate(() => window.paintedText.map((item) => item.text))
  for (const item of [...entries, 'VoceSpace', 'Open source', '开源'])
    assert.ok(!before.includes(item), 'Settings item visible before opening: ' + item)
  await click(page, text)
  for (const item of entries) await label(page, item)
  const english = text === 'Settings'
  const note = localNote(!english)
  assert.equal(await page.locator('canvas').getAttribute('aria-description'), note)
  // Wait for the moving rows to reach their resting positions.
  await page.waitForFunction((name) => {
    const row = window.paintedText.find((item) => item.text === name)
    const left = innerWidth < 680 ? 0 : innerWidth - Math.min(innerWidth * 0.58, 476)
    const inset = innerWidth < 680 ? 21 : 31
    return row && Math.abs(row.x - row.w / 2 - left - inset) < 5
  }, entries[0])
  const credit = await label(page, 'VoceSpace')
  const source = await label(page, english ? 'Open source' : '开源')
  assert.ok(Math.abs(source.y - credit.y) < 3, 'credit and source share one line')
  assert.ok(source.x - source.w / 2 > credit.x + credit.w / 2, 'links do not overlap')
  const lines = await page.evaluate((y) => window.paintedText.filter((item) => item.y > y + 8), credit.y)
  assert.equal(lines.map((item) => item.text).join(english ? ' ' : ''), note)
  assert.ok(lines.length <= 2 && lines[0].y - credit.y <= 21)
  for (const line of lines) assert.ok(line.x + line.w / 2 <= page.viewportSize().width - 15)
  const rows = await page.evaluate(() => window.paintedText.map((item) => item.text).join('\n'))
  assert.doesNotMatch(rows, /^(Library|动物库|ChatGPT setup|连接 ChatGPT)$/m)
  assert.doesNotMatch(rows, /^(Language|语言|Turn sound (on|off)|开启叫声|关闭叫声)$/m, 'Icons have no text rows')
}

// Use keyboard focus rings to locate the icon-only touch targets.
async function focusSettingsIcon(page, target) {
  const field = page.locator('canvas')
  await field.focus()
  const title = await label(page, /^(Settings|设置)$/)
  const names = title.text === 'Settings' ? ['Close', 'Language', 'Turn sound on'] : ['关闭', '语言', '开启叫声']
  let right = page.viewportSize().width
  for (const [index, item] of ['close', 'language', 'sound'].entries()) {
    await page.keyboard.press('Shift+Tab')
    await nextPaint(page)
    assert.equal(await field.getAttribute('aria-label'), names[index])
    const hit = await page.evaluate(() => window.focusCenter)
    assert.ok(hit.width >= 43 && hit.height >= 43 && Math.abs(hit.y - title.y) < 6, item + ' in header')
    const gap = right - hit.x - hit.width / 2
    assert.ok(gap >= -1 && gap <= 24, item + ' fits at the right without overlap')
    right = hit.x - hit.width / 2
    assert.ok(right > title.x + title.w / 2, item + ' clears the title')
    if (item === target) return hit
  }
  assert.fail('Unknown settings icon: ' + target)
}

async function lastRows(page) {
  // More community animals can push the built-in gallery below the fold.
  const { width, height } = page.viewportSize()
  await page.mouse.move(width - 50, height - 50)
  await page.mouse.wheel(0, 10000)
  await nextPaint(page)
}

async function openLibrary(page) {
  await openSettings(page)
  const title = (await label(page, /^(Adopt an animal|领养动物)$/)).text
  await click(page, title)
  await label(page, title)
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

async function openTools(page) {
  await click(page, '•••')
  await label(page, animalTools[0])
  const visible = await page.evaluate(() => window.paintedText.map((t) => t.text))
  assert.deepEqual(
    visible.slice(visible.indexOf('•••') + 1, visible.indexOf('•••') + 1 + animalTools.length),
    animalTools,
  )
  for (const item of ['Zoo Feed', 'Turn sound on', 'Copy MCP link', 'Ability', 'Remove preview'])
    assert.ok(!visible.includes(item), item + ' should not be in the menu')
}

async function start(width, height, screenshot) {
  const page = await canvas(width, height)
  await mockClipboard(page)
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
  for (const item of ['by', 'Han Su', 'Feed', 'Remove from my Zoo']) await label(page, item)
  await singleAdoptionChoice(page)
  const labels = await page.evaluate(() => window.paintedText.map((item) => item.text))
  for (const action of [
    'Choose a starter',
    'Edit',
    'Appearance',
    'Name',
    'Save',
    'Ability',
    'Local ability',
    publishLabel,
    shareLabel,
  ])
    assert.ok(!labels.includes(action), 'readers must not see ' + action)
  await surface(page)
  if (width < 600) {
    await openTools(page)
    await click(page, 'Copy feed link')
    assert.equal(await page.evaluate(() => window.copied), site + '/feed/creator_suhan1996.xml')
    await click(page, '•••')
    await click(page, 'Local ability')
    await label(page, /Return to Zoo/)
    await noManualEditor(page)
    await click(page, 'Enable here')
    await click(page, 'Copy for chat')
    assert.equal(await page.evaluate(() => window.copied), returnPrompt('en'))
    await click(page, 'Run once')
    await label(page, 'capi capi')
    await surface(page)
    await photo(page, 'capi-return')
    const history = () =>
      page.evaluate((id) => JSON.parse(localStorage.getItem('zoo:agent:v1:mine:' + id)).history, capiId)
    const messages = await history()
    assert.deepEqual(
      messages.map((m) => m.text),
      ['capi capi'],
    )
    // Finish the manual preview before simulating a separate chat return.
    await home(page)
    await page.evaluate(() => {
      window.capiGreeting = (_, seconds) => {
        window.nodding = seconds >= 0 && seconds < 3
      }
    })
    await page.goto(base + '/viewer.html#greet')
    await page.waitForFunction(() => location.hash === '' && window.nodding)
    await nextPaint(page)
    assert.ok(await page.evaluate(() => window.paintedText.every((t) => !t.text.includes('capi capi'))))
    assert.deepEqual(await history(), messages, 'a nod accompanying a chat reply never repeats the greeting')
  }
  return page
}

async function readopt(a, b) {
  await click(a, 'Remove from my Zoo')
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
  await click(a, 'Just adopt')
  await label(a, 'Remove from my Zoo')
  await label(a, 'Feed')
  await a.reload()
  await home(a)
}

async function noManualEditor(page) {
  const visible = await page.evaluate(() => window.paintedText.map((p) => p.text))
  for (const action of ['Appearance', 'Name', 'Use .js', '形象', '名字', '使用 .js'])
    assert.ok(!visible.includes(action), 'Unexpected manual edit option ' + action)
  assert.equal(await page.getByRole('textbox').count(), 0)
}

function chatGuides(zh = false) {
  const publish = zh ? publishLabelZh : publishLabel
  const share = zh ? shareLabelZh : shareLabel
  return [
    {
      action: zh ? '编辑' : 'Edit',
      title: zh ? '编辑动物' : 'Edit character',
      id: 'edit',
    },
    { action: publish, title: publish, id: 'publish' },
    { action: share, title: share, id: 'share' },
  ]
}

async function personalActions(page, zh = false) {
  const { width, height } = page.viewportSize()
  const left = width < 680 ? 0 : width - Math.min(width * 0.58, 476)
  const inset = width < 680 ? 21 : 31
  const author = await label(page, zh ? '作者  你' : 'by you')
  const rows = await Promise.all([
    label(page, zh ? '选择初始动物' : 'Choose a starter'),
    ...chatGuides(zh).map(({ action }) => label(page, action)),
  ])
  let bottom = author.y + author.h / 2
  for (const { x, y, w, h, text } of rows) {
    assert.ok(y - h / 2 > bottom, `“${text}” must be in its own row below the preceding text`)
    assert.ok(Math.abs(x - w / 2 - left - inset) < 4, `“${text}” must align with the Settings rows`)
    assert.ok(
      x + w / 2 < width - inset - 18 && y + h / 2 <= height,
      `“${text}” must fit before the right arrow at ${width}px`,
    )
    bottom = y + h / 2
  }
  // The arrows are canvas paths. Check for visible ink at the end of each row.
  assert.ok(
    await page.locator('canvas:visible').evaluate(
      (canvas, { rows, inset }) => {
        const ctx = canvas.getContext('2d')
        const scale = canvas.width / canvas.clientWidth
        return rows.every(({ y }) => {
          const x = canvas.width - (inset + 20) * scale
          const pixels = ctx.getImageData(x, (y - 10) * scale, 20 * scale, 20 * scale).data
          return pixels.some((value, i) => i % 4 === 1 && value < 150)
        })
      },
      { rows, inset },
    ),
    'Each row has an arrow at the right edge',
  )
  return width - left
}

async function personalPanel(page, screenshot) {
  await openPet(page, 'Milo')
  const rowWidth = await personalActions(page)
  await noManualEditor(page)
  const menu = await page.evaluate(() => window.paintedText.map((p) => p.text))
  for (const old of [
    'Talk',
    'Unpublish',
    'Copy subscription link',
    'Login',
    'Publish',
    'Publish in chat',
    'MCP',
    'Export .js',
    'Library',
    'Adopt an animal',
    'Copy AI prompt',
    'Save',
  ])
    assert.ok(!menu.includes(old))
  await photo(page, screenshot)
  // The starter picker is its own row, never a set of hidden tab stops.
  const canvas = page.locator('canvas:visible')
  const starter = 'Choose a starter'
  for (const name of [starter, 'Edit', publishLabel, shareLabel, 'More', 'Close', starter]) {
    await page.keyboard.press('Tab')
    await nextPaint(page)
    assert.equal(await canvas.getAttribute('aria-label'), name)
    if (name !== 'More' && name !== 'Close')
      assert.ok((await page.evaluate(() => window.focusCenter.width)) >= rowWidth - 1, name + ' spans the row')
  }
  await page.keyboard.press('Escape')
  await home(page)
}

async function typeInto(page, field, text) {
  await click(page, field)
  await page.getByRole('textbox', { name: field, exact: true }).fill(text)
  await page.keyboard.press('Enter')
  await nextPaint(page)
}

async function chatActions(page, animal, zh = false) {
  const copy = zh ? '复制提示词' : 'Copy prompt'
  const requests = []
  const track = (request) => requests.push(request.url())
  const sent = []
  // The fixture intercepts only the local route. The context blocks all remote writes.
  await page.route(base + '/api/characters', async (route) => {
    const req = route.request()
    sent.push({ method: req.method(), body: req.postDataJSON(), headers: await req.allHeaders() })
    await route.fulfill({ status: 202, json: { state: 'queued', handle: 'zoo-1234567890abcdee' } })
  })
  const before = await page.evaluate(() => localStorage.getItem('zoo:local:v1'))
  const suffix = zh ? '-zh' : page.viewportSize().width < 600 ? '-mobile' : ''
  page.on('request', track)
  const expected = animal.sketch ? { ...animal, sketch: animal.sketch.replace(/^\/\/.*\n/, '') } : animal
  for (const { action, title, id } of chatGuides(zh)) {
    const previous = await page.evaluate(() => window.copied)
    // Test both ends of the full-width rows. Touch the arrow on mobile.
    const row = await label(page, action)
    const { width } = page.viewportSize()
    await tap(page, width < 600 ? { x: width - 30, y: row.y } : row)
    await label(page, title)
    await noManualEditor(page)
    await surface(page)
    assert.equal(await page.evaluate(() => window.copied), previous, 'Opening a page must not copy anything')
    const labels = await page.evaluate(() => window.paintedText.map((t) => t.text))
    await photo(page, id + '-chat' + suffix)
    if (id === 'edit') {
      assert.ok(labels.join('').includes(animal.name), 'The guide names the animal being edited')
      const guide = labels.join(zh ? '' : ' ')
      assert.match(guide, zh ? /同一个标签页/ : /same tab/i)
      assert.ok(!labels.includes(zh ? '复制电脑版提示词' : 'Copy desktop prompt'))
      await label(page, zh ? '「把我家动物的毛色改成淡紫色。」' : '“Give my animal a lavender coat.”')
      await click(page, copy)
      await label(page, zh ? '粘贴到 AI 对话中' : 'Paste into your AI chat')
      const prompt = await page.evaluate(() => window.copied)
      assert.doesNotMatch(prompt, /node |127\.0\.0\.1|localhost|start\.(en|zh)\.md/i)
      assert.doesNotMatch(prompt, /creator_suhan1996|creator_zoo-|zoo_(web|mcp|hook)_/)
      await label(page, zh ? '粘贴回复' : 'Paste reply')
      if (animal.sketch) assert.doesNotMatch(prompt, /https?:/)
      else {
        assert.ok(prompt.includes('https://zoo.voce.chat/preview.html#design=1'))
        assert.match(prompt, zh ? /当前 AI 应用内/ : /this AI app’s built-in browser/)
      }
      assert.doesNotMatch(prompt, /viewer\.html|start#design/)
      assert.doesNotMatch(prompt, /design_animal|&color=b7a4df/)
      assert.doesNotMatch(prompt, /submit_character|share_link|confirmPublic|private drawing note|Capybara|Yuzu/)
      const target = JSON.parse(prompt.trimEnd().split('\n').at(-1))
      assert.deepEqual(target, expected, 'Only the current animal’s editable drawing goes into chat')
    } else if (id === 'publish') {
      const review = zh ? '预览投稿' : 'Review'
      const submit = zh ? '提交审核' : 'Submit for review'
      const name = zh ? '小溪' : 'River'
      assert.doesNotMatch(labels.join(' '), /GitHub username|Email|邮箱|用户名/)
      await typeInto(page, zh ? '公开署名' : 'Public author name', name)
      await click(page, review)
      await label(page, submit)
      const preview = await page.evaluate(() => window.paintedText.map((t) => t.text).join(''))
      assert.ok(preview.includes(name) && preview.includes(animal.name) && preview.includes('GitHub'))
      assert.ok(!preview.includes('private drawing note'))
      assert.deepEqual(requests, [], 'Editing and reviewing must not submit or fetch anything')
      await photo(page, 'review' + suffix)
      await click(page, submit)
      await label(page, zh ? '已提交审核' : 'Submitted for review')
      assert.equal(sent.length, 1)
      const [{ method, body, headers }] = sent
      assert.equal(method, 'POST')
      assert.equal(headers['content-type'], 'application/json')
      for (const header of ['authorization', 'cookie', 'referer']) assert.equal(headers[header], undefined)
      assert.deepEqual(body, { author: { name }, animal: expected, confirmPublic: true })
      await page.keyboard.press('Escape')
      await label(page, review)
    } else {
      const link = 'https://example.org/reading'
      const note = zh ? '一起看吧' : 'Something to read'
      await typeInto(page, zh ? '链接' : 'Link', link)
      await typeInto(page, zh ? '留言' : 'Note', note)
      await click(page, zh ? '复制分享内容' : 'Copy link note')
      await label(page, zh ? '已复制分享内容' : 'Note copied')
      assert.equal(await page.evaluate(() => window.copied), [animal.name, note, link].join('\n'))
    }
    await page.keyboard.press('Escape')
    await label(page, '•••')
  }
  page.off('request', track)
  assert.deepEqual(requests, [base + '/api/characters'], 'Only confirming a public character may send a request')
  assert.equal(await page.evaluate(() => window.draft), undefined)
  assert.equal(await page.evaluate(() => localStorage.getItem('zoo:local:v1')), before)
}

async function publication(a, b) {
  await personalPanel(b, 'menu-mobile')
  await b.goto(designURL(base, { species: 'axolotl' }))
  await label(b, 'Milo')
  await click(b, 'Save')
  await home(b)
  await b.reload()
  await home(b)
  assert.deepEqual(await b.evaluate(() => JSON.parse(localStorage.getItem('zoo:local:v1')).pet), {
    name: 'Milo',
    species: 'axolotl',
    color: species.axolotl[1],
  })
  await personalPanel(a, 'menu')
  await a.goto(designURL(base, { name: 'Capybara' }))
  await label(a, 'Choose a different name of 1–12 characters.')
  assert.deepEqual(await a.evaluate(() => JSON.parse(localStorage.getItem('zoo:local:v1')).pet), starterAnimal)
  await a.goto(designURL(base, { name: 'Maru' }))
  await label(a, 'Maru')
  await click(a, 'Save')
  await home(a, ['Capybara', 'Maru'])
  await a.reload()
  await home(a, ['Capybara', 'Maru'])
  await openPet(a, 'Maru')
  await label(a, 'by you')
  await chatActions(a, { ...starterAnimal, name: 'Maru' })

  const custom = {
    name: 'Luna',
    species: 'frog',
    color: '#85c2db',
    sketch: '// private drawing note\nfunction drawAnimal(p,z) {\n  p.fill(z.color)\n  p.circle(0,0,64)\n}',
  }
  await b.goto(designURL(base, custom))
  await click(b, 'Save')
  await home(b, ['Capybara', 'Luna'])
  await openPet(b, 'Luna')
  await chatActions(b, custom)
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

async function mockShare(page, mode) {
  await page.addInitScript((mode) => {
    window.shares = []
    // Never invoke the platform share sheet, even on a device that supports it.
    const share = async (data) => {
      window.shares.push(data)
      if (window.shares.length === 1) throw new DOMException('Cancelled', 'AbortError')
    }
    Object.defineProperties(navigator, {
      share: { value: mode === 'absent' ? undefined : share },
      canShare: { value: () => mode === 'supported' },
    })
  }, mode)
}

function promptLaunch(message, zh = false) {
  assert.equal(
    message,
    setupPrompt((english, chinese) => (zh ? chinese : english)),
  )
  assert.deepEqual(message.split('\n'), [
    zh ? '帮我搭建 Zoo，让我直接在这里玩。' : 'Make my Zoo playable in this chat.',
    startURL,
  ])
}

async function invite(page, native, zh = false) {
  const action = zh ? '分享…' : 'Share…'
  const copy = zh ? '复制提示词' : 'Copy prompt'
  await label(page, zh ? '分享 Zoo' : 'Share Zoo')
  await label(page, copy)
  await label(page, /zoo\.voce\.chat\/start/)
  const last = await label(page, zh ? '复制链接' : 'Copy link')
  assert.ok(last.y + last.h / 2 < page.viewportSize().height, 'Sharing actions fit beneath the invitation')
  await surface(page)
  assert.equal(await page.evaluate(() => window.copied), undefined)
  assert.deepEqual(await page.evaluate(() => window.shares), [])
  assert.equal(await page.evaluate((name) => window.paintedText.some((t) => t.text === name), action), native)
  await photo(page, 'share-zoo-' + (zh ? 'zh' : page.viewportSize().width))
  const invitation = await page.evaluate(() => window.paintedText.map((t) => t.text).join(' '))
  assert.doesNotMatch(invitation, /ChatGPT|full prompt|完整提示词|Zoo-state\.json|chat\.js/i)
  if (native) {
    await click(page, action)
    assert.equal(await page.evaluate(() => window.shares.length), 1)
    assert.equal(await page.evaluate(() => window.copied), undefined, 'Cancellation must not copy the prompt')
    await click(page, action)
    assert.equal(await page.evaluate(() => window.copied), undefined)
  }
  await click(page, zh ? '复制链接' : 'Copy link')
  assert.equal(await page.evaluate(() => window.copied), startURL)
  await click(page, copy)
  await label(page, zh ? '提示词已复制' : 'Prompt copied')
  const prompt = await page.evaluate(() => window.copied)
  promptLaunch(prompt, zh)
  assert.ok(invitation.replace(/\s/g, '').includes(prompt.replace(/\s/g, '')))
  assert.doesNotMatch(
    prompt,
    /localhost|127\.0\.0\.1|#design|drawAnimal|creator_|zoo_(web|mcp|hook|feed)_|兔子|Yuzu/i,
  )
  const payload = { title: 'Zoo', text: prompt }
  assert.deepEqual(await page.evaluate(() => window.shares), native ? [payload, payload] : [])
  assert.equal(await page.evaluate(() => window.draft), undefined)
}

const landingSource = new URL('../public/index.html', import.meta.url).href
async function simpleLanding(page) {
  assert.equal(await page.locator('button').count(), 1)
  assert.equal(await page.locator('details, summary, a, footer, #apps, #old-save, #preview').count(), 0)
  const items = await page.locator('h1, #instruction, #prompt, button').allInnerTexts()
  assert.equal(items.length, 4)
  const normalize = (value) => value.trim().replace(/\s+/g, ' ')
  assert.equal(normalize(await page.locator('body').innerText()), normalize(items.join(' ')))
}

async function copyStarter(page, name, zh = false, address = base + '/') {
  await page.goto(address)
  const button = page.getByRole('button', { name: zh ? '复制提示词' : 'Copy prompt', exact: true })
  await button.waitFor()
  const canvas = page.locator('#animals canvas')
  await canvas.waitFor()
  // With motion enabled, the pair should move even before the first interaction.
  const frame = await canvas.evaluateHandle((el) => el.toDataURL())
  await page.waitForFunction((first) => document.querySelector('#animals canvas').toDataURL() !== first, frame, {
    polling: 200,
  })
  await frame.dispose()
  await simpleLanding(page)
  assert.equal(await page.locator('html').getAttribute('lang'), zh ? 'zh' : 'en')
  assert.equal(await page.getByRole('application').count(), 0)
  const text = await page.locator('body').innerText()
  assert.match(text, zh ? /粘贴/ : /paste/i)
  const prompt = page.locator('#prompt')
  assert.ok(await prompt.isVisible())
  const displayed = await prompt.innerText()
  promptLaunch(displayed, zh)
  assert.doesNotMatch(
    text.replace(displayed, ''),
    /Settings|设置|Get started|开始体验|Download Zoo.html|复制链接|Copy link/i,
  )
  assert.ok(
    await prompt.evaluate((el) => {
      const style = getComputedStyle(el)
      const height = el.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
      return height <= parseFloat(style.lineHeight) * 2 + 1
    }),
  )
  const instruction = await page.getByRole('status').boundingBox()
  const preview = await prompt.boundingBox()
  const box = await button.boundingBox()
  assert.ok(instruction.y + instruction.height <= preview.y && preview.y + preview.height <= box.y + 1)
  assert.ok(preview.x >= 0 && preview.x + preview.width <= page.viewportSize().width && preview.y >= 0)
  assert.ok(box.y >= 0 && box.y + box.height <= page.viewportSize().height)
  await photo(page, name)
  // The p5 pair can look back and react without entering a personal Zoo.
  const art = await page.locator('#animals').boundingBox()
  // Locate the real coat pixels so tests follow the same responsive grid as Zoo.
  const coats = await canvas.evaluate(
    (canvas, colors) => {
      const { width, height } = canvas
      const scale = canvas.clientWidth / width
      const pixels = canvas.getContext('2d').getImageData(0, 0, width, height).data
      return colors.map((hex) => {
        const rgb = parseInt(hex.slice(1), 16)
        let left = width,
          right = 0,
          top = height,
          bottom = 0
        for (let i = 0; i < pixels.length; i += 4) {
          if (((pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2]) !== rgb) continue
          const x = (i / 4) % width,
            y = Math.floor(i / 4 / width)
          left = Math.min(left, x)
          right = Math.max(right, x)
          top = Math.min(top, y)
          bottom = Math.max(bottom, y)
        }
        return { x: ((left + right) / 2) * scale, y: ((top + bottom) / 2) * scale, size: (right - left) * scale }
      })
    },
    [starterAnimal.color, founder.animal.color],
  )
  assert.ok(coats[0].x < coats[1].x)
  const captions = []
  for (const [i, animal] of [starterAnimal, founder.animal].entries()) {
    const { x, y, size } = coats[i]
    assert.ok(size > 36 && size < 175, 'Local grid animals should fit their cells')
    await page.mouse.move(x, y)
    const caption = await label(page, animal.name)
    assert.ok(caption.y > y && caption.y + caption.h / 2 <= art.y + art.height)
    captions.push(caption)
    await page.mouse.click(x, y)
    assert.equal(page.url(), address)
    assert.equal(await page.getByRole('application').count(), 0)
  }
  // Allow the same gentle Capybara drift as on the local canvas.
  assert.ok(Math.abs(captions[0].y - captions[1].y) < 8, 'Both animals share a grid row')
  assert.ok(Math.abs(captions[0].x + captions[1].x - art.width) < 8, 'The pair is centered')
  await page.mouse.move(1, 1)
  assert.equal(await page.evaluate(() => window.copied), undefined)
  if (page.viewportSize().width < 600) await button.tap()
  else {
    await page.keyboard.press('Tab')
    assert.ok(await button.evaluate((el) => el === document.activeElement))
    await page.keyboard.press('Enter')
  }
  await page.getByRole('button', { name: zh ? '已复制' : 'Copied', exact: true }).waitFor()
  await page
    .getByRole('status')
    .filter({ hasText: zh ? /粘贴/ : /paste/i })
    .waitFor()
  const copied = await page.evaluate(() => window.copied)
  assert.equal(copied, displayed)
  assert.ok(await prompt.isVisible())
  assert.equal(await prompt.innerText(), displayed)
  assert.ok(await prompt.evaluate((el) => el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth))
  assert.equal(page.url(), address)
  assert.equal(await page.evaluate(() => window.draft), undefined)
  assert.equal(await page.evaluate(() => localStorage.getItem('zoo:local:v1')), null)

  await simpleLanding(page)

  // Browsers that block clipboard access still allow copying the exact same text by hand.
  await page.reload()
  await page.evaluate(() => {
    navigator.clipboard.writeText = async () => {
      throw new DOMException('Blocked', 'NotAllowedError')
    }
  })
  assert.ok(await prompt.isVisible())
  await button.click()
  await page.waitForFunction(() => !window.getSelection().isCollapsed)
  assert.ok(await prompt.isVisible())
  assert.equal(await page.evaluate(() => window.getSelection().toString()), displayed)
  assert.equal(await prompt.innerText(), displayed)
  await simpleLanding(page)
  await page.waitForFunction(
    () =>
      document.querySelector('canvas').getBoundingClientRect().bottom <=
      document.querySelector('h1').getBoundingClientRect().top,
  )
  assert.equal(page.url(), address)
  return copied
}

async function offlineLanding() {
  const dist = new URL('../dist/', import.meta.url)
  const assets = ['design-entry.js', 'p5.min.js', 'zoo-data.js', 'landing.js'].map(
    (file) => new URL(file, dist).href,
  )
  for (const address of [landingSource, new URL('index.html', dist).href]) {
    const page = await canvas(727, 900)
    await page.context().setOffline(true)
    await page.route(
      (url) => url.href === address || assets.includes(url.href),
      (route) => route.continue(),
    )
    await mockClipboard(page)
    await copyStarter(page, address === landingSource ? 'homepage-source' : 'homepage-dist', false, address)
    await page.close()
  }
}

async function landing(width, height, name) {
  const page = await canvas(width, height)
  await mockClipboard(page)
  await mockShare(page, width < 600 ? 'supported' : 'absent')
  const copied = await copyStarter(page, name)
  // Follow the copied URL against the disposable server. A plain HTML reader
  // gets the complete setup instructions without having to execute scripts.
  const launch = new URL(copied.split('\n')[1])
  assert.equal(launch.href, site + '/start')
  await page.goto(base + launch.pathname)
  assert.equal(await page.locator('script[src="/design-entry.js"]').count(), 1)
  assert.equal(
    await page.locator('script:not([src="/design-entry.js"]), canvas, svg, img, iframe, #preview').count(),
    0,
  )
  for (const lang of ['en', 'zh']) {
    const guide = await page.locator('#start-guide article[lang=' + lang + ']').innerText()
    for (const cue of [
      site + '/Zoo.html',
      site + '/chat.js',
      '<main data-zoo-chat>',
      'Zoo-state.json',
      'iPhone',
      'p5.js',
    ])
      assert.ok(guide.includes(cue), lang + ' setup guide missing ' + cue)
  }
  assert.equal(await page.evaluate(() => localStorage.getItem('zoo:local:v1')), null)
  await page.goto(base + '/viewer.html')
  await home(page)
  await openSettings(page)
  await click(page, 'My character')
  await click(page, 'Choose a starter')
  await click(page, 'Rabbit')
  await label(page, 'Copy to edit this look')
  await click(page, 'Use as is')
  await label(page, 'Edit')
  await label(page, 'Lumi')
  await page.goto(base + '/viewer.html')
  await home(page, ['Capybara', 'Lumi'])
  await page.reload()
  await home(page, ['Capybara', 'Lumi'])
  await page.goto(base + '/viewer.html?chatgpt')
  await label(page, 'Copy prompt')
  assert.equal(page.url(), base + '/viewer.html?chatgpt')
  const copy = await label(page, 'Copy prompt')
  assert.ok(copy.y < height)
  await click(page, 'Copy prompt')
  await label(page, 'Paste into ChatGPT')
  const prompt = await page.evaluate(() => window.copied)
  assert.ok(prompt.includes(site + '/preview.html#design=1') && prompt.includes('No installation'))
  assert.equal(await page.evaluate(() => window.draft), undefined)
  // Preview a reply from an ordinary chat without installing anything.
  const example = new URL(prompt.match(/\]\((https:\/\/[^)]+#design=1[^)]*)\)/)[1])
  assert.equal(example.origin, 'https://zoo.voce.chat')
  assert.equal(example.pathname, '/preview.html')
  await page.goto(base + example.pathname + example.hash)
  await label(page, 'Pip')
  await label(page, 'Save')
  assert.equal(await page.evaluate(() => JSON.parse(localStorage['zoo:local:v1']).pet.name), 'Lumi')
  await click(page, 'Save')
  await home(page, ['Capybara', 'Pip'])
  await page.reload()
  await home(page, ['Capybara', 'Pip'])
  // A returning visitor sees the same single action and keeps their customized save.
  const saved = await page.evaluate(() => localStorage.getItem('zoo:local:v1'))
  await page.goto(base)
  await page.locator('#animals canvas').waitFor()
  await simpleLanding(page)
  await page.getByRole('button', { name: 'Copy prompt', exact: true }).click()
  await page.getByRole('button', { name: 'Copied', exact: true }).waitFor()
  assert.equal(await page.evaluate(() => window.copied), copied)
  await simpleLanding(page)
  assert.equal(await page.evaluate(() => localStorage.getItem('zoo:local:v1')), saved)
  await page.goto(base + '/mcp')
  assert.equal(page.url(), base + '/start')
  await page.locator('#start-guide').waitFor()
  assert.equal(await page.evaluate(() => JSON.parse(localStorage['zoo:local:v1']).pet.name), 'Pip')
  await page.goto(base + '/@' + founder.author.handle)
  await settingsLink(page, 'Adopt an animal', 'library')
  await label(page, 'Capybara')
  await lastRows(page)
  for (const name of ['Milo', 'Vela', 'Yuzu']) await label(page, name)
  await surface(page)
  await photo(page, 'library-' + width)
  await page.goto(base + '/@' + founder.author.handle)
  await settingsLink(page, 'Save Zoo', 'portable')
  await label(page, 'Export Zoo-state.json')
  await page.keyboard.press('Escape')
  await page.waitForURL(base + '/viewer.html')
  await page.goto(base + '/@' + founder.author.handle)
  await settingsLink(page, 'Share Zoo', 'invite')
  await invite(page, width < 600)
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
    await tap(page, await focusSettingsIcon(page, 'language'))
    await click(page, text)
    await label(page, text === 'English' ? 'Language' : '语言')
    await page.keyboard.press('Escape')
    await label(page, text === 'English' ? 'My character' : '我的动物')
    await page.keyboard.press('Escape')
    await page.waitForFunction(
      () => !window.paintedText.some((item) => /^(Adopt an animal|领养动物)$/.test(item.text)),
    )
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
    assert.equal(await page.evaluate(() => window.copied), site + '/feed/creator_zoo-yuzu.xml')
  }

  await copyStarter(page, 'locale-home-zh', true)
  await page.goto(base + '/viewer.html')
  await home(page)
  await check('zh', '设置', null)
  await switchTo('English')
  await check('en', 'Settings', 'en')
  await page.goto(base)
  await page.getByRole('button', { name: 'Copy prompt', exact: true }).waitFor()
  assert.equal(await page.locator('html').getAttribute('lang'), 'en')
  await page.goto(base + '/@zoo-yuzu')
  await check('en', 'Han Su', 'en')
  await switchTo('中文')
  await check('zh', 'Han Su', null)
  await photo(page, 'locale-profile-zh')
  await page.goto(base + '/viewer.html')
  await check('zh', '设置', null)
  await openSettings(page)
  await photo(page, 'settings-zh')
  await focusSettingsIcon(page, 'sound')
  await page.keyboard.press('Enter')
  await nextPaint(page)
  assert.equal(await page.locator('canvas').getAttribute('aria-label'), '关闭叫声')
  await page.keyboard.press('Space')
  await nextPaint(page)
  assert.equal(await page.locator('canvas').getAttribute('aria-label'), '开启叫声')
  await page.keyboard.press('Escape')
  await home(page)
  await openLibrary(page)
  await label(page, '你的动物')
  await lastRows(page)
  await click(page, 'Yuzu')
  await label(page, '作者')
  await singleAdoptionChoice(page)
  await label(page, 'Han Su')
  await click(page, '领养')
  await label(page, '认识 Yuzu')
  await click(page, '仅领养')
  await label(page, '从我的动物园移除')
  assert.ok(await page.evaluate(() => window.paintedText.every((t) => t.text !== '编辑')))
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
  await label(page, 'Remove from my Zoo')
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
  await personalActions(page, true)
  await noManualEditor(page)
  await photo(page, 'locale-my-character-zh')
  await click(page, '•••')
  await label(page, '导出 .js')
  assert.ok(await page.evaluate(() => window.paintedText.every((t) => t.text !== '复制 AI 提示词')))
  await page.keyboard.press('Escape')
  await nextPaint(page)
  await chatActions(page, starterAnimal, true)

  // A name can itself be a translated species label. Keep the two independent.
  const name = '兔子'
  await page.goto(designURL(base, { name }))
  await label(page, name)
  await noManualEditor(page)
  await click(page, '保存')
  await home(page, ['Capybara', name, 'Yuzu'])
  await switchTo('English')
  await check('en', 'Settings', 'en')
  await openPet(page, name)
  await label(page, 'by you')
  await label(page, name)
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('zoo:local:v1')).pet), {
    ...starterAnimal,
    name,
  })
  await page.goto(base + '/viewer.html')
  await switchTo('中文')
  await check('zh', '设置', null)
  await home(page, ['Capybara', name, 'Yuzu'])
  // Invitations stay generic even with a renamed animal and extra adoptions.
  await mockShare(page, 'unsupported')
  await page.goto(base + '/viewer.html?invite')
  await invite(page, false, true)
  await page.goto(base + '/viewer.html?chatgpt')
  await label(page, '在浏览器里玩')
  const setup = await page.evaluate(() => window.paintedText.map((t) => t.text).join(''))
  assert.match(setup, /ChatGPT 免费版.*无需安装插件.*手机.*网页版/)
  assert.doesNotMatch(setup, /MCP/)
  await click(page, '复制提示词')
  await label(page, '粘贴到 ChatGPT')
  const prompt = await page.evaluate(() => window.copied)
  assert.match(prompt, /不用安装.*预览 Pip.*#design=1/s)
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
  await label(page, shareLabel)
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
  await label(page, 'Remove from my Zoo')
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
  await useFounderPosts(page, [])
  await page.goto(base + '/viewer.html')
  await home(page)
  await focusPet(page, 'Capybara')
  await page.keyboard.press('Tab')
  await nextPaint(page)
  assert.equal(await page.locator('canvas').getAttribute('aria-label'), 'Settings', 'No note for an empty feed')
  await openPet(page, 'Capybara')
  await click(page, 'Feed')
  await label(page, 'Capybara’s Feed')
  await label(page, 'No news from Capybara yet.')
  await photo(page, 'empty-feed')
  await page.keyboard.press('Escape')
  await label(page, 'Remove from my Zoo')
  await page.keyboard.press('Escape')
  await home(page)
  await openSettings(page)
  await click(page, 'Zoo Feed')
  await label(page, 'No news from your animals yet.')
}

function catalog(cards) {
  const feeds = {}
  const directory = cards.map(({ author, animal, posts }) => {
    const id = 'creator_' + author.handle
    feeds[id] = rss(creatorFeed({ ...animal, author, id, posts }, base))
    return { author, animal }
  })
  return { directory, feeds }
}

async function useFounderPosts(page, posts) {
  const snapshot = catalog([{ ...founder, posts }])
  await page.route(base + '/zoo-data.js', (route) =>
    route.fulfill({ body: 'window.zooSnapshot = ' + JSON.stringify(snapshot), contentType: 'text/javascript' }),
  )
}

async function focusNote(page, zh = false) {
  const { center } = await focusPet(page, 'Capybara')
  await page.keyboard.press('Tab')
  await nextPaint(page)
  const name = zh ? '阅读 Capybara 的动态' : 'Read Capybara’s post'
  assert.equal(await page.locator('canvas').getAttribute('aria-label'), name)
  const note = await page.evaluate(() => window.focusCenter)
  assert.ok(note.width >= 43 && note.height >= 43, 'The note is a separate touch target')
  assert.ok(note.y < center.y && Math.abs(note.x - center.x) > center.width / 4, 'Note sits by the head')
  return note
}

async function readRepost() {
  const story = founder.posts.find((post) => post.image && post.imageAlt && post.imageAltZh && post.summaryZh)
  assert.ok(story, 'An illustrated bilingual story ships in the feed')
  const domain = new URL(story.url).host
  for (const zh of [false, true]) {
    const page = zh ? await canvas(390, 844, 'zh-CN') : await canvas(1280, 800)
    await useFounderPosts(page, [story])
    // A decoded image must reach the visible p5 surface, including after a cached reopen.
    await page.addInitScript(() => {
      const proto = CanvasRenderingContext2D.prototype
      const draw = proto.drawImage
      proto.drawImage = function (image, ...args) {
        draw.call(this, image, ...args)
        if (this.canvas.isConnected && (image.naturalWidth || image instanceof ImageBitmap)) {
          const [x, y, w, h] = args.slice(-4)
          const center = this.getTransform().transformPoint({ x: x + w / 2, y: y + h / 2 })
          if (
            w > 0 &&
            h > 0 &&
            center.x > 0 &&
            center.x < this.canvas.width &&
            center.y > 0 &&
            center.y < this.canvas.height
          )
            window.paintedImage = true
        }
      }
    })
    await page.goto(base + '/viewer.html')
    await home(page)
    const requests = []
    page.on('request', (request) => requests.push(request.url()))
    const note = await focusNote(page, zh)
    if (zh) await tap(page, note)
    else {
      await page.keyboard.press('Enter')
      await label(page, domain)
      await page.keyboard.press('Escape')
      await nextPaint(page)
      assert.equal(await page.locator('canvas').getAttribute('aria-label'), 'Read Capybara’s post')
      await page.keyboard.press('Space')
    }
    await label(page, domain)
    await page.waitForFunction(() => window.paintedImage)
    const description = await page.locator('canvas').getAttribute('aria-label')
    assert.ok(description.includes(zh ? story.imageAltZh : story.imageAlt))
    const title = zh ? story.titleZh : story.title
    const summary = zh ? story.summaryZh : story.summary
    const lines = await page.evaluate(() => window.paintedText)
    const headline = lines.find(({ text }) => title.startsWith(text))
    assert.ok(headline, 'The headline appears in the selected language')
    const body = lines
      .map(({ text }) => text)
      .join('')
      .replace(/\s/g, '')
    assert.ok(body.includes((title + summary).replace(/\s/g, '')), 'The complete title and summary are painted')
    const author = await label(page, 'Capybara')
    const action = await label(page, zh ? '打开链接' : 'Open link')
    const { width, height } = page.viewportSize()
    const left = headline.x - headline.w / 2
    const right = action.x + action.w / 2
    assert.ok(Math.abs(left + right - width) < 32 && Math.abs(author.y + action.y - height) < 24, 'Centered post')
    await surface(page)
    await photo(page, zh ? 'repost-zh' : 'repost-en')
    assert.equal(await page.evaluate(() => window.draft), undefined, 'Reading a post keeps its source closed')
    assert.deepEqual(requests, [], 'The repost is rendered entirely from the local feed')
    await tap(page, action)
    assert.equal(await page.evaluate(() => window.draft), story.url)
    await tap(page, { x: 5, y: 5 })
    await home(page)
    await tap(page, await focusNote(page, zh))
    await label(page, domain)
    await page.keyboard.press('Escape')
    await home(page)
    await page.evaluate(() => {
      window.paintedImage = false
    })
    await openSettings(page)
    await click(page, zh ? '动物园动态' : 'Zoo Feed')
    await label(page, domain)
    await page.waitForFunction(() => window.paintedImage)
    await surface(page)
    assert.deepEqual(requests, [], 'Browsing the illustrated feed stays offline')
  }
}

async function readNewsletter() {
  const page = await canvas(360, 720)
  await page.clock.install()
  const posts = Array.from({ length: 12 }, (_, index) => ({
    id: index + 1,
    title: 'Studio ' + (index + 1),
    url: 'https://example.org/reading-' + (index + 1),
    category: ['web', 'image', 'news', 'video'][index % 4],
    publishedAt: new Date(Date.UTC(2026, 0, 1, index)).toISOString(),
  }))
  // Use a bundled, public snapshot with no external page or media requests.
  await useFounderPosts(page, posts)
  await page.goto(base + '/viewer.html')
  await home(page)
  await tap(page, await focusNote(page))
  await label(page, 'Studio 12')
  await label(page, 'Open link')
  await page.keyboard.press('Escape')
  await home(page)
  await openSettings(page)
  await click(page, 'Zoo Feed')
  await label(page, 'Studio 12')
  await page.mouse.move(160, 360)
  await page.mouse.wheel(0, 1700)
  await click(page, 'More')
  await page.mouse.wheel(0, 700)
  const row = await label(page, 'Studio 1')
  await click(page, 'Studio 1')
  await label(page, 'Open link')
  assert.ok(
    await page.evaluate(() => window.paintedText.every((t) => !/Load preview|Retry preview/.test(t.text))),
  )
  await click(page, 'Summarize pasted text')
  await typeInto(page, 'Excerpt', 'A short note about drawing with a clock.')
  await click(page, 'Summarize locally')
  await label(page, /A short note/)
  assert.equal(await page.evaluate(() => window.draft), undefined)
  await click(page, 'Open link')
  assert.equal(await page.evaluate(() => window.draft), posts[0].url)
  await page.keyboard.press('Escape')
  await label(page, 'Studio 2')
  const restored = await label(page, 'Studio 1')
  assert.ok(Math.abs(restored.y - row.y) < 4, 'Returning from a post preserves the reading position')
}

async function narrowKeyboard() {
  const page = await canvas(320, 568)
  await mockClipboard(page)
  await page.goto(base + '/viewer.html')
  await home(page)
  const field = page.locator('canvas')
  assert.match(await field.getAttribute('aria-label'), /Milo \(yours\)/)
  await openSettings(page)
  await photo(page, 'settings-320')
  const sound = await focusSettingsIcon(page, 'sound')
  await page.keyboard.press('Enter')
  await nextPaint(page)
  assert.equal(await field.getAttribute('aria-label'), 'Turn sound off')
  await tap(page, sound)
  await focusSettingsIcon(page, 'sound')
  for (const [name, href] of [...credits].reverse()) {
    await page.keyboard.press('Shift+Tab')
    await nextPaint(page)
    assert.equal(await field.getAttribute('aria-label'), name)
    await page.keyboard.press('Enter')
    assert.equal(await page.evaluate(() => window.draft), href)
  }
  await tap(page, { x: 288, y: 39 })
  await home(page)
  await openSettings(page)
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => window.paintedText.length === 1)
  assert.equal(await field.getAttribute('aria-label'), 'Settings')
  assert.deepEqual(await page.evaluate(() => window.paintedText.map((t) => t.text)), ['Settings'])
  for (const target of ['Milo', 'Capybara', 'Read Capybara’s post', 'Settings', 'Milo']) {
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
  assert.equal(await field.getAttribute('aria-label'), 'Adopt an animal')
  await page.keyboard.press('Tab')
  await nextPaint(page)
  assert.equal(await field.getAttribute('aria-label'), 'My character')
  await page.keyboard.press('Enter')
  await personalActions(page)
  await page.keyboard.press('Escape')
  await home(page)
  await openPet(page, 'Milo')
  await page.keyboard.press('Shift+Tab')
  await nextPaint(page)
  await page.keyboard.press('Shift+Tab')
  await nextPaint(page)
  assert.equal(await field.getAttribute('aria-label'), 'More')
  await page.keyboard.press('Enter')
  await label(page, 'Local ability')
  // Only secondary utilities belong in More. The actions behind it
  // stay painted but must not be keyboard targets while the menu is open.
  for (const target of [...animalTools, animalTools[0]]) {
    await page.keyboard.press('Tab')
    await nextPaint(page)
    assert.equal(await field.getAttribute('aria-label'), target)
  }
  assert.ok(
    await page.evaluate(() =>
      window.paintedText.every((t) => !['Adopt an animal', 'Copy AI prompt'].includes(t.text)),
    ),
  )
  await page.keyboard.press('Escape')
  await nextPaint(page)
  await page.keyboard.press('Escape')
  await home(page)
  for (const [index, { action, title, id }] of chatGuides().entries()) {
    await openPet(page, 'Milo')
    for (let i = 0; i <= index + 1; i++) {
      await page.keyboard.press('Tab')
      await nextPaint(page)
    }
    assert.equal(await field.getAttribute('aria-label'), action)
    await page.keyboard.press('Enter')
    await label(page, title)
    await noManualEditor(page)
    if (id !== 'edit') {
      const fieldName = id === 'publish' ? 'Public author name' : 'Link'
      await label(page, fieldName)
      await page.keyboard.press('Tab')
      await nextPaint(page)
      assert.equal(await field.getAttribute('aria-label'), fieldName)
      await page.keyboard.press('Escape')
      await label(page, '•••')
      await page.keyboard.press('Escape')
      await home(page)
      continue
    }
    for (const target of ['Copy prompt', 'Paste reply', 'Back', 'Close', 'Copy prompt']) {
      await page.keyboard.press('Tab')
      await nextPaint(page)
      assert.equal(await field.getAttribute('aria-label'), target)
    }
    const copy = await label(page, 'Copy prompt')
    assert.ok(copy.y < 568 && copy.y > 78)
    await photo(page, id + '-chat-narrow')
    await page.keyboard.press('Enter')
    await label(page, 'Paste into your AI chat')
    assert.ok((await page.evaluate(() => window.copied)).includes('https://zoo.voce.chat/preview.html#design=1'))
    await page.keyboard.press('Escape')
    await label(page, '•••')
    await page.keyboard.press('Escape')
    await home(page)
  }
}

async function reloadPreview(page, name, save = 'Save') {
  await label(page, save)
  assert.equal(new URL(page.url()).hash, '', 'Preview data stays out of the address bar')
  const saved = () => page.evaluate(() => localStorage.getItem('zoo:local:v1'))
  const before = await saved()
  await page.reload()
  await label(page, name)
  await label(page, save)
  assert.equal(new URL(page.url()).hash, '')
  assert.equal(await saved(), before, 'Reloading a preview must not commit it')
}

// A real chat can return a custom animated drawing on top of a different
// template, followed by a second reply that only mentions the color or name.
async function chatRevisions() {
  const page = await canvas(375, 700, 'zh-CN')
  await mockClipboard(page)
  const pet = {
    name: '云朵',
    species: 'axolotl',
    color: '#dcbfa1',
    sketch:
      'function drawAnimal(p,z){p.fill(z.color);p.ellipse(z.gazeX,p.sin(z.t),60,50);p.fill(28,47,76);p.ellipse(0,-35+z.joy,38,8)}',
  }
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('zoo:local:v1')))
  const paste = (patch) =>
    page.evaluate((data) => {
      const clipboardData = new DataTransfer()
      clipboardData.setData('text/plain', '更新好了。\n```json\n' + JSON.stringify(data) + '\n```')
      window.dispatchEvent(new ClipboardEvent('paste', { clipboardData }))
    }, patch)
  const hash = new URL(designURL(site, pet)).hash
  await page.goto(base + '/start' + hash, { waitUntil: 'commit' })
  await page.waitForURL(base + '/preview.html')
  await label(page, pet.name)
  assert.equal(await read(), null)
  await reloadPreview(page, pet.name, '保存')
  await page.keyboard.press('Escape')
  assert.equal(await read(), null)
  await page.goto(base + '/preview.html#design=1&sketch=broken')
  await label(page, '编辑动物')
  await label(page, '粘贴回复')
  assert.equal(await read(), null)
  await page.goto(base + '/viewer.html?mine')
  await click(page, '编辑')
  const before = await read()
  await page.evaluate((value) => {
    navigator.clipboard.readText = async () => JSON.stringify(value)
  }, pet)
  await click(page, '粘贴回复')
  await label(page, pet.name)
  await paste({ name: '云', species: pet.species })
  await label(page, '云')
  await reloadPreview(page, '云', '保存')
  await paste({ subscriptions: {} })
  await label(page, '请让 AI 重新生成动物预览。')
  await paste({ color: '#88dd88' })
  await nextPaint(page)
  await label(page, '云')
  assert.deepEqual(await read(), before)
  await click(page, '保存')
  await home(page, ['云', 'Capybara'])
  await page.reload()
  await home(page, ['云', 'Capybara'])
  assert.deepEqual(await read(), { ...before, pet: { ...pet, name: '云', color: '#88dd88' } })
}

async function chooseStarter() {
  for (const [width, height, zh] of [
    [1280, 780, false],
    [320, 568, true],
  ]) {
    const page = await canvas(width, height, zh ? 'zh-CN' : 'en-US')
    await mockClipboard(page)
    const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('zoo:local:v1')))
    const pick = zh ? '选择初始动物' : 'Choose a starter'
    const copy = zh ? '复制提示词，修改造型' : 'Copy to edit this look'
    const keep = zh ? '直接使用' : 'Use as is'
    const save = zh ? '保存' : 'Save'
    const rabbit = zh ? '兔子' : 'Rabbit'
    await page.goto(base + '/viewer.html?mine')
    await label(page, pick)
    const initial = await stored()
    await click(page, pick)
    await surface(page)
    for (const names of Object.values(species)) await label(page, names[zh ? 0 : 2])
    await photo(page, 'starters-' + width)
    await click(page, rabbit)
    await label(page, 'Lumi')
    await label(page, copy)
    const subtitle = await label(
      page,
      zh ? '粘贴到当前 AI 对话中继续设计。' : 'Paste into your current AI chat to continue.',
    )
    assert.ok(subtitle.x + subtitle.w / 2 < width - 30)
    await label(page, keep)
    assert.ok(await page.evaluate((save) => window.paintedText.every((t) => t.text !== save), save))
    await photo(page, 'starter-preview-' + width)
    await page.keyboard.press('Escape')
    await label(page, rabbit)
    assert.deepEqual(await stored(), initial)
    await click(page, rabbit)
    await click(page, copy)
    const paste = zh ? '粘贴回复' : 'Paste reply'
    await label(page, paste)
    const target = await page.evaluate(() => window.copied)
    assert.deepEqual(JSON.parse(target.split('\n').at(-1)), {
      name: 'Lumi',
      species: 'rabbit',
      color: species.rabbit[1],
    })
    assert.doesNotMatch(target, /Milo|127\.0\.0\.1|node edit|creator_/)
    const firstCanvas = await page.locator('canvas').elementHandle()
    const reply = (data) =>
      page.evaluate((data) => {
        const clipboardData = new DataTransfer()
        clipboardData.setData('text/plain', JSON.stringify(data))
        window.dispatchEvent(new ClipboardEvent('paste', { clipboardData }))
      }, data)
    await reply({ name: 'Bad', subscriptions: {} })
    await label(page, zh ? '请让 AI 重新生成动物预览。' : 'Ask for a new animal preview.')
    assert.deepEqual(await stored(), initial)
    await reply({ name: 'Pip', color: '#91d9bd' })
    await label(page, 'Pip')
    await photo(page, 'starter-changing-' + width)
    assert.deepEqual(await stored(), initial)
    await page.evaluate((color) => {
      navigator.clipboard.readText = async () => JSON.stringify({ name: 'Lumi', color })
    }, species.rabbit[1])
    await click(page, paste)
    await label(page, 'Lumi')
    assert.ok(await firstCanvas.evaluate((node) => node === document.querySelector('canvas')))
    assert.deepEqual(await stored(), initial)
    await click(page, save)
    await label(page, zh ? '编辑' : 'Edit')
    await label(page, 'Lumi')
    await photo(page, 'starter-saved-' + width)
    const pet = { name: 'Lumi', species: 'rabbit', color: species.rabbit[1] }
    assert.deepEqual(await stored(), { ...initial, pet })
    if (!zh) {
      await openTools(page)
      await click(page, 'Copy feed link')
      await label(page, 'No public link for this animal yet.')
      assert.equal(await page.evaluate(() => window.copied), target)
    }
    await page.goto(base + '/viewer.html')
    await home(page, ['Lumi', 'Capybara'])

    // Switching away from a hand-drawn pet keeps its name, and only an
    // explicit Save removes the old drawing, even for the same species.
    const custom = { ...pet, name: '月亮', sketch: 'function drawAnimal(p,z){p.circle(0,0,48)}' }
    await page.goto(designURL(base, custom))
    await click(page, save)
    await home(page, ['月亮', 'Capybara'])
    await openPet(page, custom.name)
    await click(page, pick)
    await click(page, rabbit)
    await label(page, zh ? /自绘/ : /custom drawing/)
    await label(page, custom.name)
    assert.deepEqual((await stored()).pet, custom)
    await click(page, keep)
    await label(page, pick)
    assert.deepEqual(await stored(), { ...initial, pet: { ...pet, name: custom.name } })

    // A pasted starter can still receive the next AI reply after reloading.
    await click(page, pick)
    await click(page, rabbit)
    await click(page, copy)
    await label(page, paste)
    await reply({ name: 'Sunny' })
    await reloadPreview(page, 'Sunny', save)
    await label(page, paste)
    await reply({ color: '#ffd93d' })
    await nextPaint(page)
    await click(page, save)
    assert.deepEqual((await stored()).pet, { ...pet, name: 'Sunny', color: '#ffd93d' })
  }
}

async function designDraft() {
  const page = await canvas(390, 844)
  const viewer = base + '/viewer.html'
  const preview = viewer + '#design=1&name=Pip&species=fox&color=91d9bd'
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('zoo:local:v1')))
  await page.goto(viewer + '#design=1&color=ffd93d')
  await reloadPreview(page, 'Milo')
  assert.deepEqual((await stored()).pet, starterAnimal)
  await click(page, 'Save')
  await home(page)
  const initial = await stored()
  assert.deepEqual(initial.pet, { ...starterAnimal, color: '#ffd93d' })
  await page.reload()
  await home(page)
  assert.deepEqual(await stored(), initial)

  await page.goto(preview)
  await label(page, 'My character')
  await label(page, 'Pip')
  await label(page, 'Save')
  await noManualEditor(page)
  await surface(page)
  await photo(page, 'chat-design-mobile')
  assert.equal(page.url(), viewer, 'The preview fragment is consumed on arrival')
  await page.keyboard.press('Escape')
  await home(page)
  await page.reload()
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

// A name-only chat edit must keep the personal drawing, even if its old
// name was the starter's. Check the label actually painted on the field.
async function renameDrawing() {
  const page = await canvas(1200, 800)
  const pet = {
    name: 'Milo',
    species: 'cat',
    color: '#ee9bbe',
    sketch: 'function drawAnimal(p,z){p.fill(z.color);p.circle(-32,0,30);p.circle(32,0,30);p.circle(0,0,66)}',
  }
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('zoo:local:v1')).pet)
  await page.goto(designURL(base, pet))
  await click(page, 'Save')
  await home(page)
  assert.deepEqual(await saved(), pet)

  for (const [before, name] of [
    ['Milo', 'Bunny'],
    ['Bunny', '月亮'],
  ]) {
    // First load the link from chat, then navigate via a same-page hash.
    await page.goto(base + '/viewer.html#design=1&name=' + encodeURIComponent(name))
    await label(page, name)
    assert.deepEqual(await saved(), { ...pet, name: before })
    if (name === 'Bunny') {
      await reloadPreview(page, name)
      // A second partial AI reply can arrive before the owner has saved the rename.
      await page.evaluate(() => {
        location.hash = 'design=1&color=f8a5c3'
      })
      await page.waitForFunction(() => !location.hash)
      await nextPaint(page)
      await reloadPreview(page, name)
      assert.deepEqual(await saved(), pet)
      pet.color = '#f8a5c3'
    }
    await click(page, 'Save')
    await label(page, 'Saved as ' + name)
    await home(page, ['Capybara', name])
    assert.deepEqual(await saved(), { ...pet, name })
    const { center } = await focusPet(page, name)
    await page.keyboard.press('Escape')
    await home(page, ['Capybara', name])
    await page.mouse.move(center.x, center.y)
    await label(page, name)
    assert.ok(await page.evaluate((old) => window.paintedText.every((t) => t.text !== old), before))
    await page.reload()
    await home(page, ['Capybara', name])
    assert.deepEqual(await saved(), { ...pet, name })
  }
}

async function drawerPages() {
  for (const [width, height] of [
    [1280, 780],
    [375, 710],
  ]) {
    const page = await canvas(width, height)
    await mockClipboard(page)
    await page.goto(base + '/viewer.html')
    const firstCanvas = await page.locator('canvas').elementHandle()
    await openSettings(page)
    await photo(page, 'settings-' + width)
    const credit = await label(page, 'VoceSpace')
    assert.ok(credit.y > height - 72 && credit.y > (await label(page, 'Share Zoo')).y)
    for (const [name, href] of credits) {
      await click(page, name)
      assert.equal(await page.evaluate(() => window.draft), href)
    }
    const left = width < 680 ? 0 : width - 476
    const x = left + (width < 680 ? 31 : 41)
    const y = width < 680 ? 39 : 46
    for (const [row, inside] of [
      ['Adopt an animal', 'Capybara'],
      ['Save Zoo', 'Export Zoo-state.json'],
      ['My character', shareLabel],
      ['Language', 'English'],
      ['Share Zoo', 'Copy prompt'],
    ]) {
      if (row === 'Language') await tap(page, await focusSettingsIcon(page, 'language'))
      else await click(page, row)
      await label(page, inside)
      if (row === 'My character') {
        await noManualEditor(page)
        await click(page, 'Edit')
        await label(page, 'Edit character')
        await noManualEditor(page)
        await tap(page, { x, y })
        await label(page, inside)
      }
      assert.ok(await page.evaluate(() => window.paintedText.every((t) => t.text !== 'VoceSpace')))
      assert.equal(await page.locator('canvas').getAttribute('aria-description'), null)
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

async function stalePreview() {
  const first = await canvas(390, 844)
  await first.goto(designURL(base, { name: 'Pip' }))
  await reloadPreview(first, 'Pip')
  const second = await first.context().newPage()
  await second.goto(designURL(base, { name: 'Echo' }))
  await label(second, 'Echo')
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
  await label(page, 'Remove from my Zoo')
  assert.ok(await page.evaluate(() => window.paintedText.every((p) => p.text !== 'Appearance')))
  await page.keyboard.press('Escape')
  await home(page)
  assert.ok(inCorner((await focusPet(page, 'Capybara')).center))
  await tap(page, await focusNote(page))
  await label(page, 'Open link')
}

async function pettingSounds() {
  for (const mobile of [false, true]) {
    const page = mobile ? await canvas(390, 844) : await canvas(1200, 800)
    if (!mobile) await page.clock.install()
    await page.addInitScript(() => {
      window.animalCalls = []
      const start = AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start = function (...args) {
        // Web Audio can detach the channel data when playback begins.
        const samples = this.buffer?.getChannelData(0).slice()
        start.apply(this, args)
        window.animalCalls.push(samples)
      }
    })
    async function expectCalls(count, message, timeout = 4000) {
      await page.waitForFunction((n) => window.animalCalls.length >= n, count, { timeout })
      assert.equal(await page.evaluate(() => window.animalCalls.length), count, message)
      assert.ok(
        await page.evaluate(() =>
          window.animalCalls.every((samples) => samples?.some((x) => Math.abs(x) > 0.001)),
        ),
        'Each animal call plays non-silent audio',
      )
    }
    await page.goto(base + '/viewer.html')
    await home(page)
    const { center } = await focusPet(page, 'Milo')
    const stroke = async (...offsets) => {
      for (const dx of offsets) await page.mouse.move(center.x + dx, center.y)
    }
    if (!mobile) {
      await stroke(-35, 35, -35)
      await expectCalls(0, 'Petting respects mute')
    }
    await openSettings(page)
    await tap(page, await focusSettingsIcon(page, 'sound'))
    await page.keyboard.press('Escape')
    await home(page)
    await expectCalls(1, 'Enabling sound plays one call from the resident')
    if (!mobile) {
      await page.clock.fastForward(46000)
      await nextPaint(page)
      await expectCalls(1, 'Leaving Zoo idle past 45 seconds does not play another call')
      await stroke(-35, -32, -35, 35)
      await expectCalls(1, 'Jitter and a single pass are silent')
      await stroke(0, -35)
      await expectCalls(2, 'A return stroke plays one call')
      await openPet(page, 'Capybara')
      await expectCalls(3, 'Tapping Capybara plays one call')
      assert.ok(
        await page.evaluate(() => {
          const [, milo, capybara] = window.animalCalls
          return milo.length !== capybara.length || milo.some((x, i) => x !== capybara[i])
        }),
        'Milo and Capybara have different calls',
      )
      continue
    }

    // Playwright taps do not expose touch duration or pressure.
    const session = await page.context().newCDPSession(page)
    const touch = (type, x = center.x, force = 0.5) =>
      session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x, y: center.y, force }],
      })
    await touch('touchStart')
    await touch('touchMove', center.x + 80)
    await page.waitForTimeout(650) // Keep dragging past the long-press threshold.
    await touch('touchEnd')
    await home(page)
    await expectCalls(1, 'Dragging cancels the hold')
    const { center: moved } = await focusPet(page, 'Milo')
    assert.ok(moved.x > center.x + 65)
    await touch('touchStart', moved.x)
    await expectCalls(2, 'A long press plays one call before release')
    await touch('touchEnd')
    await home(page)
    await expectCalls(2, 'Releasing a long press stays silent')
    await touch('touchStart', moved.x)
    await touch('touchMove', moved.x + 2, 0.9)
    await expectCalls(3, 'Rising pressure plays before the 500 ms hold timer', 300)
    await touch('touchEnd')
    await home(page)
    await expectCalls(3, 'Releasing a firm press stays silent')
    await tap(page, moved)
    await label(page, 'Edit')
    await expectCalls(4, 'A short tap still opens the animal and plays its call')
    await session.detach()
  }
}

async function layoutAcrossProfiles() {
  const original = await canvas(1366, 832)
  // Trigger the eight-animal grid without relying on a particular guest submission.
  const imports = starterChoices(starterAnimal)
    .slice(1, 7)
    .map((pet, i) => ({ ...pet, id: 'local_' + i }))
  const names = ['Milo', 'Capybara', ...imports.map((pet) => pet.name)]
  await original.addInitScript(
    (saved) => {
      if (!localStorage.getItem('zoo:local:v1')) localStorage.setItem('zoo:local:v1', JSON.stringify(saved))
    },
    { pet: starterAnimal, subscriptions: { creator_suhan1996: 'adopt' }, imports },
  )
  await original.goto(base + '/viewer.html')
  await home(original, names)
  await dragPet(original, 'Milo', 1020, 420)
  await openPet(original, 'Capybara')
  await click(original, 'Han Su')

  const profile = await original.context().newPage()
  await profile.goto(await original.evaluate(() => window.draft))
  const meet = await label(profile, 'Meet Capybara in Zoo')
  await profile.mouse.click(meet.x, meet.y)
  await label(profile, 'Remove from my Zoo')
  for (const page of [profile, original]) {
    await page.bringToFront()
    await page.keyboard.press('Escape')
    await home(page, names)
    const { center } = await focusPet(page, 'Milo')
    assert.ok(Math.hypot(center.x - 1020, center.y - 420) < 5, 'Meeting an animal preserves the layout')
  }
  await original.reload()
  await home(original, names)
  const { center } = await focusPet(original, 'Milo')
  assert.ok(Math.hypot(center.x - 1020, center.y - 420) < 5, 'Reload restores the dragged position')

  // The other viewer is already open. A later drop should reach it without another reload.
  await dragPet(original, 'Capybara', 344, 420)
  await profile.bringToFront()
  await focusPet(profile, 'Capybara')
  await profile.waitForFunction(() => Math.hypot(window.focusCenter.x - 344, window.focusCenter.y - 420) < 5)
}

async function exchangeSketch() {
  const author = await canvas(390, 844)
  await author.goto(designURL(base, { name: '青柠' }))
  await label(author, '青柠')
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
  await openTools(reader)
  await reader.keyboard.press('Escape')
  await nextPaint(reader)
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
    await label(page, 'Capybara')
    await label(page, 'Adopted')
    await singleAdoptionChoice(page)
    const initial = await page.evaluate(() => window.paintedText.filter((t) => t.text === 'Adopted').length)
    assert.equal(initial, 1, 'only the founder starts adopted')
    await lastRows(page)
    for (const name of ['Milo', 'Vela', 'Yuzu']) await label(page, name)
    await label(page, 'Yours')
    assert.ok(await page.evaluate(() => window.paintedText.every((t) => t.text !== 'Sumi')))
    await surface(page)
  }
  await click(a, 'Milo')
  await label(a, 'Edit')
  await label(a, shareLabel)
  await noManualEditor(a)
  await a.keyboard.press('Escape')
  await label(a, 'Adopt an animal')
  // The action at the end of a library row adopts without opening a profile.
  const yuzu = await label(a, 'Yuzu')
  const adopt = await a.evaluate(
    (y) => window.paintedText.find((t) => t.text === 'Adopt' && Math.abs(t.y - y) < 25),
    yuzu.y,
  )
  await a.mouse.click(adopt.x, adopt.y)
  await label(a, 'Meet Yuzu')
  await label(a, 'Enable')
  await label(a, 'Run once')
  await photo(a, 'meet-yuzu')
  await click(a, 'Just adopt')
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
  await click(b, 'Just adopt')
  await label(b, 'Remove from my Zoo')
  for (let i = 0; i < 2; i++) {
    await b.keyboard.press('Escape')
    await nextPaint(b)
  }
  await home(b, ['Capybara', 'Milo', 'Vela'])
  await b.reload()
  await home(b, ['Capybara', 'Milo', 'Vela'])
  await dragPet(b, 'Vela', 240, 235)
  assert.ok((await focusPet(b, 'Vela')).center.y < 280)
  // Changing the personal animal lets the original Milo join as a separate guest.
  await a.goto(base + '/viewer.html#design=1&name=Pip&species=rabbit')
  await click(a, 'Save')
  await home(a, ['Capybara', 'Pip', 'Yuzu'])
  // Previews cannot duplicate an adopted resident. A second adoption survives leaving the gallery.
  await a.goto(base + '/viewer.html?gallery')
  await home(a, ['Capybara', 'Pip', 'Milo', 'Vela', 'Yuzu'])
  await openPet(a, 'Milo')
  await label(a, 'Han Su')
  await click(a, 'Adopt')
  await click(a, 'Just adopt')
  await label(a, 'Remove from my Zoo')
  await a.keyboard.press('Escape')
  await home(a, ['Capybara', 'Pip', 'Milo', 'Vela', 'Yuzu'])
  await openLibrary(a)
  await lastRows(a)
  await click(a, 'Leave gallery')
  await home(a, ['Capybara', 'Pip', 'Milo', 'Yuzu'])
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
  await label(a, 'Remove from my Zoo')
  await openTools(a)
  await singleAdoptionChoice(a)
  await a.keyboard.press('Escape')
  await nextPaint(a)
  await click(a, 'Remove from my Zoo')
  await label(a, 'Adopt')
  await singleAdoptionChoice(a)
  await a.keyboard.press('Escape')
  await home(a, ['Capybara', 'Pip', 'Milo'])
  await a.reload()
  await home(a, ['Capybara', 'Pip', 'Milo'])
  await a.goto(base + '/viewer.html#design=1&name=Milo&species=cat')
  await click(a, 'Save')
  await home(a, ['Capybara', 'Milo'])
  // Restoring the starter hides the duplicate, but its adoption is still removable.
  await openLibrary(a)
  await lastRows(a)
  await click(a, 'Milo')
  await click(a, 'Remove from my Zoo')
  await a.reload()
  await home(a, ['Capybara', 'Milo'])
  await openLibrary(a)
  await lastRows(a)
  await label(a, 'Yours')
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
  assert.equal(await page.evaluate(() => localStorage.getItem('zoo:rss:creator_zoo-yuzu')), null)
  await openPet(page, 'Yuzu')
  await label(page, 'Feed')
  await click(page, '•••')
  await click(page, 'Local ability')
  await click(page, 'Enable here')
  await label(page, 'Disable here')
  await page.keyboard.press('Escape')
  await click(page, 'Remove from my Zoo')
  await label(page, 'Adopt')
  assert.deepEqual(await stored(), {})
  assert.equal(await page.evaluate(() => localStorage.getItem('zoo:rss:creator_zoo-yuzu')), null)
  assert.ok(await page.evaluate(() => window.paintedText.every((t) => t.text !== 'Feed')))
  await page.reload()
  await home(page, ['Pip'])
  await openLibrary(page)
  await lastRows(page)
  await click(page, 'Yuzu')
  await click(page, 'Adopt')
  await click(page, 'Just adopt')
  await label(page, 'Feed')
  await click(page, '•••')
  await click(page, 'Local ability')
  await label(page, 'Enable here')
}

async function lateArrival() {
  const page = await canvas(375, 812)
  await mockClipboard(page)
  const guest = {
    author: { handle: 'zoo-1234567890abcdee', name: 'River', links: [], bio: '' },
    animal: { name: 'Juniper', species: 'cat', color: '#71a2e0' },
  }
  const requests = []
  let response = catalog([founder, guest])
  await page.route(base + '/api/catalog.json', async (route) => {
    const req = route.request()
    requests.push({ method: req.method(), url: req.url(), body: req.postData(), headers: await req.allHeaders() })
    if (response) await route.fulfill({ json: response })
    else await route.abort()
  })
  await page.goto(base + '/viewer.html')
  await home(page)
  assert.deepEqual(requests, [], 'No background catalog reads')
  await openLibrary(page)
  await click(page, 'Juniper')
  await label(page, 'River')
  await label(page, 'Adopt')
  await openTools(page)
  await click(page, 'Copy feed link')
  assert.equal(await page.evaluate(() => window.copied), site + '/feed/creator_' + guest.author.handle + '.xml')
  await openTools(page)
  await click(page, 'Local ability')
  await label(page, 'Adopt this animal first.')
  await click(page, 'Adopt')
  await click(page, 'Just adopt')
  await label(page, 'Remove from my Zoo')
  await page.keyboard.press('Escape')
  await label(page, 'Adopt an animal')
  await page.keyboard.press('Escape')
  await home(page, ['Capybara', 'Milo', 'Juniper'])
  assert.equal(requests.length, 1, 'Adopting and going back must not send any more requests')

  // Only a new visit refreshes the catalog. No request identifies the adopted guest.
  guest.animal.name = 'Willow'
  response = catalog([founder, guest])
  await openLibrary(page)
  await label(page, 'Willow')
  await page.keyboard.press('Escape')
  await home(page, ['Capybara', 'Milo', 'Willow'])
  assert.equal(requests.length, 2)
  await page.reload()
  await home(page, ['Capybara', 'Milo', 'Willow'])
  assert.equal(requests.length, 2)
  for (const fallback of [null, { directory: [founder], feeds: {} }]) {
    response = fallback
    await openLibrary(page)
    await label(page, /Showing saved animals/)
    await label(page, 'Willow')
    await page.keyboard.press('Escape')
    await home(page, ['Capybara', 'Milo', 'Willow'])
  }
  assert.equal(requests.length, 4)
  for (const req of requests) {
    assert.equal(req.method, 'GET')
    assert.equal(req.url, base + '/api/catalog.json')
    assert.equal(req.body, null)
    for (const header of ['cookie', 'authorization', 'referer']) assert.equal(req.headers[header], undefined)
  }
}

async function artists() {
  const page = await canvas(1280, 800)
  await page.goto(base + '/viewer.html?gallery')
  await home(page, ['Capybara', 'Milo', 'Vela', 'Yuzu'])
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
  const updated = await exportExample('Yuzu')
  const code = await exportExample('Vela')
  await home(page, ['Capybara', 'Milo', 'Vela', 'Yuzu'])
  await openLibrary(page)
  // The gallery action follows all published animals and may be below the fold.
  await page.mouse.move(1100, 500)
  await page.mouse.wheel(0, 10000)
  await click(page, 'Leave gallery')
  await home(page)
  // A custom drawing arriving from chat is a preview until the owner saves it.
  const [vela] = await readAnimals(new Blob([code]))
  const preview = designURL(base, vela)
  await page.goto(preview)
  await label(page, 'Vela')
  await noManualEditor(page)
  await page.keyboard.press('Escape')
  await home(page)
  await page.goto(preview)
  await label(page, 'Vela')
  await click(page, 'Save')
  await home(page, ['Capybara', 'Vela'])
  await page.reload()
  await home(page, ['Capybara', 'Vela'])
  await openPet(page, 'Vela')
  await label(page, 'Han Su')
  await click(page, '•••')
  const saved = page.waitForEvent('download')
  await click(page, 'Export .js')
  assert.equal(readFileSync(await (await saved).path(), 'utf8'), code)

  // A reviewed drawing refreshes in place on a later catalog visit.
  const reader = await canvas(390, 844)
  const [yuzu] = await readAnimals(new Blob([updated]))
  const author = { handle: 'artist', name: 'Artist', links: [], bio: '' }
  let animal = vela
  await reader.route(base + '/api/catalog.json', (r) =>
    r.fulfill({ json: catalog([founder, { author, animal }]) }),
  )
  await reader.goto(base + '/viewer.html')
  await home(reader)
  await openLibrary(reader)
  await label(reader, 'Artist')
  await click(reader, 'Vela')
  await label(reader, 'Artist')
  await click(reader, 'Adopt')
  await click(reader, 'Just adopt')
  await label(reader, 'Remove from my Zoo')
  for (let k = 0; k < 2; k++) {
    await reader.keyboard.press('Escape')
    await nextPaint(reader)
  }
  await home(reader, ['Capybara', 'Milo', 'Vela'])
  animal = yuzu
  await openLibrary(reader)
  await label(reader, 'Yuzu')
  await reader.keyboard.press('Escape')
  await home(reader, ['Capybara', 'Milo', 'Yuzu'])
  assert.equal(
    await reader.evaluate(
      () =>
        JSON.parse(localStorage.getItem('zoo:catalog:v1')).directory.find(
          (item) => item.author.handle === 'artist',
        ).animal.sketch,
    ),
    yuzu.sketch,
  )
}

try {
  assert.equal(founder.animal.name, 'Capybara')
  assert.equal(founder.animal.species, 'capybara')
  await offlineLanding()
  await chatRevisions()
  await renameDrawing()
  const desktop = await start(1440, 900, 'desktop')
  const mobile = await start(390, 844, 'mobile')
  await chooseStarter()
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
  await readRepost()
  await readNewsletter()
  await narrowKeyboard()
  await stalePreview()
  await dragNearCorner()
  await pettingSounds()
  await layoutAcrossProfiles()
  await exchangeSketch()
  await artists()
  assert.deepEqual(errors, [])
  assert.deepEqual(forbidden, [])
  assert.ok(reads.has('/zoo-data.js'))
  assert.ok(reads.has('/api/catalog.json'))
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

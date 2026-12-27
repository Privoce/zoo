// Use the real MCP response in a disposable host. Only the host side of the
// MCP Apps bridge is simulated; no account, ChatGPT page or local Zoo is used.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { chromium } from 'playwright'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { createZoo } from '../src/server.js'
import { starterAnimal } from '../public/starter.js'

const browser = await chromium.launch({ channel: process.env.ZOO_BROWSER || 'chrome' })
const client = new Client({ name: 'zoo-widget-test', version: '1' })
let base = process.env.ZOO_WIDGET_BASE,
  server,
  zoo
const errors = []

function host({ result, view, url, message, decline, locale }) {
  let frame = document.createElement('iframe')
  frame.sandbox = 'allow-scripts' // Opaque origin, no localStorage.
  frame.width = view === 'library' ? '375' : '620'
  frame.height = '460'
  frame.src = url
  window.methods = []
  window.messages = []
  window.freshWidget = (next) => {
    result = next
    const previous = frame
    frame = previous.cloneNode()
    previous.replaceWith(frame)
  }
  window.addEventListener('message', ({ source, data }) => {
    if (source !== frame.contentWindow) return
    if (data?.followUp) return window.messages.push(data.followUp)
    if (data?.jsonrpc !== '2.0') return
    window.methods.push(data.method)
    const send = (msg) => source.postMessage({ jsonrpc: '2.0', ...msg }, '*')
    if (data.method === 'ui/initialize') {
      send({
        id: data.id,
        result: {
          protocolVersion: data.params.protocolVersion,
          hostInfo: { name: 'test', version: '1' },
          hostCapabilities: { openLinks: {}, ...(message && { message }) },
          hostContext: {
            displayMode: 'inline',
            locale,
            containerDimensions: { width: frame.clientWidth, maxHeight: 520 },
          },
        },
      })
    } else if (data.method === 'ui/notifications/initialized') {
      window.deliver = (next) => {
        const output = next.structuredContent
        send({
          method: 'ui/notifications/tool-input',
          params: { arguments: output.design ?? { view: output.view } },
        })
        send({ method: 'ui/notifications/tool-result', params: next })
      }
      window.deliver(result)
    } else if (data.method === 'ui/open-link') {
      window.opened = data.params.url
      send({ id: data.id, result: {} })
    } else if (data.method === 'ui/message') {
      window.messages.push(data.params)
      send({ id: data.id, result: decline ? { isError: true } : {} })
    } else if (data.method === 'ui/notifications/size-changed' && data.params.height) {
      frame.height = String(Math.min(520, data.params.height))
    }
  })
  document.body.append(frame)
}

function editTarget(text) {
  assert.match(text, /design_animal/)
  assert.doesNotMatch(text, /submit_character|share_link|confirmPublic|creator_|Capybara|Yuzu/)
  return JSON.parse(text.trimEnd().split('\n').at(-1))
}

async function check(resource, view, { message, decline = false, legacy = false, locale = 'en-US' } = {}) {
  const design = (draft) => client.callTool({ name: 'design_animal', arguments: draft })
  const pip = { name: 'Pip', species: 'fox', color: '#a97adb' }
  // The MCP reply may use a different language from the user's host canvas.
  const chineseHost = locale === 'zh-CN'
  const result =
    view === 'design'
      ? await design(pip)
      : await client.callTool({ name: 'show_zoo', arguments: { view, ...(chineseHost && { language: 'en' }) } })
  if (chineseHost) assert.match(result.content[0].text, /Open Zoo/)
  assert.equal(result.structuredContent?.view, view)
  const { resourceDomains, connectDomains } = resource._meta.ui.csp
  const csp =
    "default-src 'none'; style-src 'unsafe-inline'; script-src " +
    resourceDomains.join(' ') +
    '; connect-src ' +
    connectDomains.join(' ')
  const page = await browser.newPage({ locale: 'en-US' })
  if (legacy) {
    await page.addInitScript(() => {
      if (window === window.parent) return
      window.openai = {
        sendFollowUpMessage: async (followUp) => window.parent.postMessage({ followUp }, '*'),
      }
    })
  }
  page.setDefaultTimeout(12000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    // p5 probes accelerometer events at startup. Leave sensors disabled.
    if (m.type() === 'error' && !m.text().startsWith('Permissions policy violation: accelerometer'))
      errors.push(m.text())
  })
  const hostServer = createServer((req, res) => {
    res.setHeader('Content-Type', 'text/html')
    if (req.url === '/widget') {
      res.setHeader('Content-Security-Policy', csp)
      return res.end(resource.text)
    }
    res.end('<!doctype html><body></body>')
  }).listen(0, '127.0.0.1')
  page.on('close', () => hostServer.close())
  await once(hostServer, 'listening')
  const origin = 'http://127.0.0.1:' + hostServer.address().port
  const url = origin + '/widget'
  await page.route('**/*', (route) => {
    const req = route.request()
    if (req.url() === origin + '/' || req.url() === url) return route.continue()
    const dest = new URL(req.url())
    if (
      dest.origin === base &&
      req.method() === 'GET' &&
      !req.headers().cookie &&
      !req.headers().authorization &&
      /^\/(?:[\w.-]+\.js|feed\/[\w-]+\.xml|creators\.json)$/.test(dest.pathname) &&
      !dest.search
    )
      return route.continue()
    errors.push('Unexpected widget request ' + req.method() + ' ' + req.url())
    return route.abort()
  })
  await page.goto(origin)
  await page.evaluate(host, { result, view, url, message, decline, locale })
  const frame = page.frameLocator('iframe')
  const canvas = frame.locator('canvas[role=application]')
  const labelled = (name) => frame.getByRole('application', { name, exact: true }).waitFor()
  const titles = {
    library: chineseHost ? '领养动物' : 'Adopt an animal',
    gallery: /Milo .*Capybara.*Yuzu/,
    zoo: 'Milo (yours), Capybara',
    design: 'My character',
  }
  await labelled(titles[view])
  assert.equal(await canvas.count(), 1)
  assert.equal(await frame.locator('#fallback').isVisible(), false)
  const box = await canvas.boundingBox()
  assert.ok(box.width >= 375 && box.height >= 250, 'Usable inline size')
  async function focusAction(target) {
    for (let i = 0; i < 25; i++) {
      const label = await canvas.getAttribute('aria-label')
      if (label === target) return
      await canvas.press('Tab')
      await frame.getByRole('application', { name: label, exact: true }).waitFor({ state: 'hidden' })
    }
    assert.fail('Missing canvas action ' + target)
  }
  if (view === 'zoo') {
    const acceptsText = !!message?.text || legacy
    const useFollowUp = legacy && !message?.text
    assert.equal(await canvas.evaluate(() => 'chatPrompt' in window.zooWidget), acceptsText)
    // There is only a p5 canvas. Observe its fallback guidance as it paints.
    const widgetFrame = page.frame({ url })
    const waitForPaint = (text) => widgetFrame.waitForFunction((text) => window.painted.has(text), text)
    await canvas.evaluate((el) => {
      const context = el.getContext('2d')
      const paint = context.fillText
      window.painted = new Set()
      context.fillText = function (text, ...args) {
        window.painted.add(text)
        return paint.call(this, text, ...args)
      }
    })
    let count = 0
    const publish = 'Ready to publish?'
    for (const [action, example] of [
      ['Edit', '“Give my animal a lavender coat.”'],
      [publish, '“Publish my animal to Zoo.”'],
      ['Have something to share?', '“Share this link on my animal’s feed.”'],
    ]) {
      const title = action === 'Edit' ? 'Edit character' : action
      await focusAction('Milo')
      await canvas.press('Enter')
      await labelled('Milo · by you')
      await focusAction(action)
      await canvas.evaluate(() => window.painted.clear())
      await canvas.press('Enter')
      const guidance = 'Ask in this chat'
      await waitForPaint(acceptsText ? 'Continue in chat' : guidance)
      await labelled(title)
      await waitForPaint(title)
      if (action === 'Edit') await waitForPaint(example)
      assert.equal(await page.evaluate(() => window.messages.length), count, 'Opening a page must not send')
      if (acceptsText) {
        await focusAction('Continue in chat')
        await canvas.press('Enter')
        count++
        await page.waitForFunction((expected) => window.messages.length === expected, count)
        const sent = await page.evaluate(() => window.messages.at(-1))
        const text = useFollowUp ? sent.prompt : sent.content[0].text
        assert.deepEqual(
          sent,
          useFollowUp ? { prompt: text } : { role: 'user', content: [{ type: 'text', text }] },
        )
        if (action !== 'Edit') assert.match(text, /confirmPublic=false/)
        if (action === 'Edit') {
          assert.deepEqual(editTarget(text), starterAnimal)
        } else if (action === publish) {
          assert.match(text, /submit_character/)
          assert.deepEqual(JSON.parse(text.split('\n').at(-1)), starterAnimal)
        } else {
          assert.match(text, /share_link/)
          assert.doesNotMatch(text, /Milo|Capybara|drawAnimal|"species"/)
        }
      }
      if (!acceptsText || decline) {
        await waitForPaint(guidance)
        await waitForPaint(example)
        await canvas.press('Tab')
        await labelled('Back')
        await canvas.press('Escape')
        await labelled(action)
        await canvas.press('Escape')
      }
      await labelled(titles.zoo)
    }
    if (message?.text && !decline) {
      const saved = () => canvas.evaluate(() => JSON.parse(window.zooWidget.storage.getItem('zoo:local:v1')))
      const before = await saved()
      const rabbit = { name: 'Lumi', species: 'rabbit', color: '#b6a0ef' }
      await focusAction('Milo')
      await canvas.press('Enter')
      await labelled('Milo · by you')
      await focusAction('Choose a starter')
      await canvas.press('Enter')
      await waitForPaint('Rabbit')
      await focusAction('Rabbit')
      await canvas.evaluate(() => window.painted.clear())
      await canvas.press('Enter')
      await waitForPaint('Continue in chat')
      await waitForPaint('Lumi')
      assert.equal(await canvas.evaluate(() => window.painted.has('Save')), false)
      assert.equal(await page.evaluate(() => window.messages.length), count)
      assert.deepEqual(await saved(), before)
      await focusAction('Continue in chat')
      await canvas.evaluate(() => window.painted.clear())
      await canvas.press('Enter')
      count++
      await page.waitForFunction((expected) => window.messages.length === expected, count)
      assert.deepEqual(editTarget(await page.evaluate(() => window.messages.at(-1).content[0].text)), rabbit)
      await waitForPaint('Save')
      await waitForPaint('Lumi')
      assert.deepEqual(await saved(), before, 'Continuing in chat keeps Lumi a draft')
      await focusAction('Save')
      await canvas.press('Enter')
      await labelled('Lumi · by you')
      assert.deepEqual(await saved(), { ...before, pet: rabbit })
      assert.equal(await page.evaluate(() => window.messages.length), count, 'Saving must not resend the prompt')
      await focusAction('Edit')
      await canvas.press('Enter')
      await labelled('Edit character')
      await focusAction('Continue in chat')
      assert.equal(await page.evaluate(() => window.messages.length), count)
      await canvas.press('Enter')
      await labelled('Lumi (yours), Capybara')
      count++
      assert.deepEqual(editTarget(await page.evaluate(() => window.messages.at(-1).content[0].text)), rabbit)
    }
    if (!message && !legacy) {
      // Both animal menus must contain exactly these four keyboard targets.
      const tools = ['Copy feed link', 'Local ability', 'Copy MCP link', 'Export .js']
      for (const animal of ['Milo', 'Capybara']) {
        await focusAction(animal)
        await canvas.press('Enter')
        await labelled(new RegExp('^' + animal + ' · '))
        await focusAction('More')
        await canvas.evaluate(() => window.painted.clear())
        await canvas.press('Enter')
        await waitForPaint(tools[0])
        for (const tool of [...tools, tools[0]]) {
          await canvas.press('Tab')
          await labelled(tool)
        }
        await canvas.press('Escape')
        await labelled('More')
        await canvas.press('Escape')
        await labelled(titles.zoo)
      }
      // A sandbox without clipboard access can still open the public invite page.
      await canvas.evaluate(() => {
        Object.defineProperty(navigator, 'clipboard', { value: undefined })
        Object.defineProperty(navigator, 'share', { value: undefined })
      })
      await focusAction('Settings')
      await canvas.press('Enter')
      await waitForPaint('Share Zoo')
      await focusAction('Share Zoo')
      await canvas.press('Enter')
      await waitForPaint('Open in browser')
      assert.equal(await page.evaluate(() => window.opened), undefined)
      await focusAction('Open in browser')
      await canvas.press('Enter')
      await page.waitForFunction(() => window.opened)
      assert.equal(await page.evaluate(() => window.opened), base + '/viewer.html?invite')
    }
    assert.equal(await page.evaluate(() => window.messages.length), count)
  }
  if (view === 'design') {
    const deliver = async (next) => {
      assert.equal(next.structuredContent?.view, 'design')
      await page.evaluate((payload) => window.deliver(payload), next)
      await labelled(titles.design)
    }
    const deliverGlobals = (next) =>
      canvas.evaluate(async (_, toolOutput) => {
        window.dispatchEvent(new CustomEvent('openai:set_globals', { detail: { globals: { toolOutput } } }))
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      }, next.structuredContent)
    const painted = (color) =>
      canvas.evaluate((el, hex) => {
        const [r, g, b] = hex
          .slice(1)
          .match(/../g)
          .map((v) => parseInt(v, 16))
        const pixels = el.getContext('2d').getImageData(0, 0, el.width, el.height).data
        for (let i = 0; i < pixels.length; i += 4)
          if (pixels[i] === r && pixels[i + 1] === g && pixels[i + 2] === b) return true
        return false
      }, color)
    // A new design is never installed just by receiving a tool result.
    await canvas.press('Escape')
    await labelled(titles.zoo)
    // The host's second copy of this result must not reopen a dismissed draft.
    await deliverGlobals(result)
    await labelled(titles.zoo)
    await deliver(result)
    await focusAction('Save')
    await canvas.press('Enter')
    await labelled('Pip (yours), Capybara')
    assert.ok(await painted('#a97adb'), 'Saved fox has the proposed coat color')
    // Simulate a model changing one field in the supplied design. Each response
    // opens a fresh opaque iframe, with no access to the previous widget's pet.
    const savedPet = () => canvas.evaluate(() => JSON.parse(window.zooWidget.storage.getItem('zoo:local:v1')).pet)
    let current = pip
    for (const change of [{ color: '#b7a4df' }, { name: 'Clover' }]) {
      const count = await page.evaluate(() => window.messages.length)
      await focusAction(current.name)
      await canvas.press('Enter')
      await labelled(current.name + ' · by you')
      await focusAction('Edit')
      await canvas.press('Enter')
      await labelled('Edit character')
      await focusAction('Continue in chat')
      assert.equal(await page.evaluate(() => window.messages.length), count)
      await canvas.press('Enter')
      await labelled(current.name + ' (yours), Capybara')
      const sent = await page.evaluate(() => window.messages)
      assert.equal(sent.length, count + 1)
      const target = editTarget(sent.at(-1).content[0].text)
      assert.deepEqual(target, current)
      assert.deepEqual(await savedPet(), current)
      const next = await design({ ...target, ...change })
      current = { ...current, ...change }
      assert.deepEqual(next.structuredContent?.design, current)
      await page.evaluate((payload) => window.freshWidget(payload), next)
      await labelled(titles.design)
      assert.deepEqual(await savedPet(), starterAnimal, 'The fresh widget waits for Save')
      await focusAction('Save')
      await canvas.press('Enter')
      await labelled(current.name + ' (yours), Capybara')
      assert.deepEqual(await savedPet(), current)
      assert.ok(await painted(current.color))
    }
    // Reuse the same widget for successive proposals. Save only the last one.
    await deliver(await design({ name: 'Rae', species: 'rabbit' }))
    await focusAction('Save')
    const sketch = `function drawAnimal(p, z) {
      p.noStroke()
      p.fill('#14ac79')
      p.ellipse(0, 0, 86, 74)
      p.fill('#141416')
      p.circle(-14 + z.gazeX, 0, 6)
      p.circle(14 + z.gazeX, 0, 6)
    }`
    await deliver(await design({ name: 'Lumi', species: 'frog', sketch }))
    await focusAction('Save')
    await canvas.press('Enter')
    await labelled('Lumi (yours), Capybara')
    assert.ok(await painted('#14ac79'), 'Saved animal uses the custom p5 drawing')
    await deliverGlobals(await design({ name: '月' }))
    await labelled(titles.design)
    await focusAction('Save')
    await canvas.press('Enter')
    await labelled('月 (yours), Capybara')
    assert.ok(await painted('#14ac79'), 'A rename keeps the local artwork')
    assert.equal(await page.evaluate(() => window.messages.length), 2, 'Only Continue sends a chat prompt')
  }
  if (view === 'library') {
    await focusAction(chineseHost ? '领养 Yuzu' : 'Adopt Yuzu')
    const feed = page.waitForResponse(base + '/feed/creator_zoo-yuzu.xml')
    await canvas.press('Enter')
    assert.ok((await feed).ok())
    await canvas.press('Escape')
    await labelled(chineseHost ? 'Milo（你的动物）, Capybara, Yuzu' : 'Milo (yours), Capybara, Yuzu')
  }
  if (view === 'gallery') {
    // Locate Yuzu by the orange coat the sketch actually painted.
    const center = () =>
      canvas.evaluate((el) => {
        const { width, height } = el
        const pixels = el.getContext('2d').getImageData(0, 0, width, height).data
        let x = 0,
          y = 0,
          n = 0
        for (let i = 0; i < pixels.length; i += 4)
          if (pixels[i] === 255 && pixels[i + 1] === 150 && pixels[i + 2] === 47) {
            x += (i / 4) % width
            y += Math.floor(i / 4 / width)
            n++
          }
        if (!n) throw Error('Missing Yuzu')
        return { x: x / n, y: y / n }
      })
    const start = await center()
    const x = box.width * 0.2,
      y = box.height * 0.62
    await page.mouse.move(box.x + start.x, box.y + start.y)
    await page.mouse.down()
    await page.mouse.move(box.x + x, box.y + y, { steps: 10 })
    await frame.locator('canvas[style*="grabbing"]').waitFor()
    await page.mouse.up()
    await page.mouse.move(1, 1)
    await frame.locator('canvas[style*="grabbing"]').waitFor({ state: 'hidden' })
    await labelled(/Milo .*Capybara.*Yuzu/)
    const end = await center()
    assert.ok(Math.hypot(end.x - x, end.y - y) < 15, 'Yuzu follows the drag')
  }
  const methods = await page.evaluate(() => window.methods)
  assert.ok(methods.includes('ui/notifications/initialized'))
  assert.ok(
    methods.every(
      (m) =>
        ['ui/initialize', 'ui/notifications/initialized', 'ui/notifications/size-changed'].includes(m) ||
        (view === 'zoo' && !message && m === 'ui/open-link') ||
        (message?.text && m === 'ui/message'),
    ),
    methods.join(),
  )
  await page.close()
}

try {
  if (!base) {
    server = createServer().listen(0, '127.0.0.1')
    await once(server, 'listening')
    base = 'http://127.0.0.1:' + server.address().port
    zoo = createZoo({ base })
    server.on('request', zoo.app)
  }
  base = new URL(base).origin
  await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', base)))
  const tool = (await client.listTools()).tools.find((t) => t.name === 'show_zoo')
  assert.ok(tool?._meta?.ui?.resourceUri)
  const [resource] = (await client.readResource({ uri: tool._meta.ui.resourceUri })).contents
  for (const view of ['zoo', 'library', 'gallery']) await check(resource, view)
  await check(resource, 'library', { locale: 'zh-CN' })
  await check(resource, 'design', { message: { text: {} } })
  await check(resource, 'zoo', { message: { image: {} } })
  await check(resource, 'zoo', { message: { text: {} } })
  await check(resource, 'zoo', { message: { text: {} }, decline: true })
  await check(resource, 'zoo', { legacy: true })
  // A declined MCP message must not be retried through the legacy bridge.
  await check(resource, 'zoo', { message: { text: {} }, decline: true, legacy: true })
  assert.deepEqual(errors, [])
  console.log('Passed MCP Apps sandbox, chat handoff, storage-free adoption, p5 drag and character previews.')
} finally {
  if (errors.length) console.error(errors)
  await browser.close()
  await client.close()
  server?.close()
  zoo?.close()
}

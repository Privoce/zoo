// Exercise both interactive chat formats without network or persistent storage.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { setupPrompt } from '../public/design.js'

const read = (name) => readFileSync(new URL('../dist/' + name, import.meta.url), 'utf8')
const script = read('chat.js')
const bundle = 'https://zoo.voce.chat/chat.js'
const p5 = read('p5.min.js')
assert.equal(script.split(p5).length, 2, 'Include exactly one copy of the official p5 runtime')

async function play(page, frame, mobile) {
  // The drop point lies outside Milo's starting hit area on both layouts.
  const [x, y, drop] = mobile ? [130, 240, 250] : [255, 255, 130]
  // Compare Milo's pixels only. The logo animates independently.
  const animated = await frame.evaluateHandle(
    ({ x, y }) => {
      const ctx = document.querySelector('canvas').getContext('2d')
      const pixels = () => ctx.getImageData(x - 85, y - 85, 170, 170).data
      const first = pixels()
      return () => pixels().some((value, i) => value !== first[i])
    },
    { x, y },
  )
  await frame.waitForFunction((changed) => changed(), animated)
  await animated.dispose()
  if (mobile) {
    const session = await page.context().newCDPSession(page)
    const touch = (type, x) =>
      session.send('Input.dispatchTouchEvent', { type, touchPoints: x ? [{ x, y }] : [] })
    await touch('touchStart', x)
    await touch('touchMove', drop)
    await touch('touchEnd')
    await session.detach()
  } else {
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(drop, y, { steps: 8 })
    await page.mouse.up()
  }
  await frame.waitForFunction(
    ({ drop, y }) => {
      const ctx = document.querySelector('canvas').getContext('2d')
      const [red, , blue] = ctx.getImageData(drop, y - 30, 1, 1).data
      return blue > red // Milo's blue coat has reached the drop point.
    },
    { drop, y },
  )
  if (mobile) await page.touchscreen.tap(drop, y)
  else await page.mouse.click(drop, y)
  await frame.getByRole('application', { name: 'Milo · by you', exact: true }).waitFor()
}

const browser = await chromium.launch({ channel: process.env.ZOO_BROWSER || 'chrome' })
try {
  for (const mobile of [false, true]) {
    const prompt = setupPrompt((en, zh) => (mobile ? zh : en))
    const [, guide] = prompt.split('\n')
    assert.equal(guide, 'https://zoo.voce.chat/start')
    const markdown = read(new URL(guide).pathname.slice(1) + (mobile ? '.zh.md' : '.en.md'))
    const file = 'https://zoo.voce.chat/Zoo.html'
    assert.ok(markdown.includes(file))
    assert.ok(markdown.includes(bundle))
    const compact = markdown.match(/`(<meta name="viewport"[^\n]+<\/script>)`/)[1]
    const html = read(new URL(file).pathname.slice(1))
    assert.ok(!/id="starter-preview"|<figcaption>|<svg\s+viewBox="-60/.test(html))
    const viewport = mobile ? { width: 375, height: 700 } : { width: 780, height: 580 }
    const page = await browser.newPage({
      viewport,
      locale: 'en-US',
      reducedMotion: 'no-preference',
      offline: true,
      isMobile: mobile,
      hasTouch: mobile,
    })
    page.setDefaultTimeout(6000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('popup', () => errors.push('Unexpected popup'))
    const host = 'https://chat-preview.test/'
    await page.route(host, (route) =>
      route.fulfill({
        contentType: 'text/html',
        body:
          '<meta name="viewport" content="width=device-width,initial-scale=1">' +
          '<iframe sandbox="allow-scripts" style="position:fixed;inset:0;width:100%;height:100%;border:none"></iframe>',
      }),
    )
    await page.goto(host)
    const requests = []
    page.on('request', (request) => requests.push(request.url()))
    const frame = page.frames()[1]
    async function load(source) {
      // Wait for the new document even if both runs have the same animal names.
      await page.locator('iframe').evaluate(async (el, text) => {
        const loaded = new Promise((resolve) => el.addEventListener('load', () => resolve(), { once: true }))
        el.srcdoc = text
        await loaded
      }, source)
    }
    async function show(source, name, label = name + ' (yours), Capybara') {
      await load(source)
      const canvas = frame.getByRole('application', { name: label, exact: true })
      await canvas.waitFor()
      assert.equal(await canvas.evaluate((el) => el.tagName), 'CANVAS')
      assert.equal(await frame.locator('canvas').count(), 1)
      assert.equal(await frame.locator('#starter-preview, #script-notice, svg, img, iframe, a').count(), 0)
    }
    const [block, data] = html.match(/<script type="application\/json" id="zoo-data">([^<]+)<\/script>/)
    const inline = compact.replace(/<script src="[^"]+"[^>]*>/, () => '<script>' + script)
    const artifact = inline.replace('<main ', () => block + '<main ')
    const edited = JSON.parse(data)
    edited.pet.name = '栗子'
    edited.pet.color = '#ffd93d'
    for (const source of [html, artifact]) {
      await show(source, 'Milo')
      const canvas = frame.locator('canvas')
      assert.deepEqual(await canvas.boundingBox(), { x: 0, y: 0, ...viewport })
      await play(page, frame, mobile)
      await show(
        source.replace(data, () => JSON.stringify(edited)),
        '栗子',
      )
      await page.setViewportSize({ width: viewport.height, height: viewport.width })
      await frame.waitForFunction(({ width, height }) => {
        const canvas = document.querySelector('canvas')
        return canvas.clientWidth === width && canvas.clientHeight === height
      }, page.viewportSize())
      await page.setViewportSize(viewport)
    }
    // An explicit private pick wins even when the bundled story is newer.
    const [bundled] = JSON.parse(read('feed/creator_suhan1996.json')).posts
    assert.match(bundled.image, /^data:image\/jpeg;base64,/)
    const pick = {
      title: 'A calm story',
      url: 'https://example.org/calm',
      summary: 'Quiet reading.',
      publishedAt: new Date(bundled.at - 86400000).toISOString().slice(0, 10),
    }
    // Use a distinctive solid color to verify the image reaches the canvas in the sandbox.
    const image = await page.evaluate(() => {
      const tile = document.createElement('canvas')
      const ctx = tile.getContext('2d')
      ctx.fillStyle = '#12cb83'
      ctx.fillRect(0, 0, tile.width, tile.height)
      return tile.toDataURL()
    })
    async function readPick(source, post, expected = post) {
      const tag = '<script type="application/json" id="zoo-repost">' + JSON.stringify(post) + '</script>'
      await show(
        source.replace('<main', () => tag + '<main'),
        'Milo',
      )
      const canvas = frame.locator('canvas')
      for (const name of ['Milo', 'Capybara', 'Read Capybara’s post']) {
        await canvas.press('Tab')
        await frame.getByRole('application', { name, exact: true }).waitFor()
      }
      await canvas.press('Enter')
      const name = ['Capybara', expected.title, expected.summary, new URL(expected.url).host, expected.imageAlt]
        .filter(Boolean)
        .join(' · ')
      await frame.getByRole('application', { name, exact: true }).waitFor()
      if (expected.image === image) {
        await frame.waitForFunction(() => {
          const canvas = document.querySelector('canvas')
          const pixels = canvas.getContext('2d').getImageData(canvas.width / 2, 0, 1, canvas.height).data
          return pixels.some((r, i) => i % 4 === 0 && r === 18 && pixels[i + 1] === 203 && pixels[i + 2] === 131)
        })
      }
      assert.equal(await frame.locator('img, video, iframe, a').count(), 0)
      await canvas.press('Escape')
      await frame.getByRole('application', { name: 'Read Capybara’s post', exact: true }).waitFor()
    }
    for (const source of [html, inline]) {
      await readPick(source, pick)
      await readPick(source, { ...pick, image, imageAlt: 'A green rectangle' })
      await readPick(source, { ...pick, url: 'javascript:alert(1)' }, bundled)
    }
    assert.deepEqual(requests, [], 'Reading a private pick must not fetch its source')
    // Each new sandbox has an opaque origin. A private sidecar should restore
    // the latest pet over the official seed, even when localStorage is denied.
    const save = {
      version: 1,
      pet: {
        name: '南瓜',
        species: 'cat',
        color: '#f424c5',
        sketch: 'function drawAnimal(p,z){p.fill(z.color);p.circle(0,0,56);p.fill(8,201,193);p.circle(0,0,18)}',
      },
      subscriptions: {},
      imports: [],
      preferences: { language: 'zh', sound: false },
      positions: { mine: { x: 0.65, y: 0.5, order: 10 } },
      agents: {},
    }
    const withSave = (value) =>
      artifact.replace(
        '<main ',
        () =>
          '<script type="application/json" id="zoo-state">' +
          JSON.stringify(value).replaceAll('<', '\\u003c') +
          '</script><main ',
      )
    await show(withSave(save), save.pet.name, save.pet.name + '（你的动物）')
    assert.equal(await frame.locator('html').getAttribute('lang'), 'zh')
    // Verify the restored position, coat and custom sketch on the actual canvas.
    await frame.waitForFunction(() => {
      const canvas = document.querySelector('canvas')
      const ctx = canvas.getContext('2d')
      const pixel = (offset) => ctx.getImageData(canvas.width * 0.65 + offset, canvas.height / 2, 1, 1).data
      return pixel(0).join() === '8,201,193,255' && pixel(31).join() === '244,36,197,255'
    })
    // An AI can preview a design without access to the save or clipboard.
    // Even a safe design is only a proposal until the user presses Save.
    const proposal = {
      name: '云朵',
      species: 'axolotl',
      color: '#facafe',
      sketch: 'function drawAnimal(p,z){if(z.t<99999){p.fill(z.color);p.ellipse(z.gazeX,2*p.sin(z.t),60,50)}}',
    }
    const propose = (value) =>
      withSave(save).replace(
        '<main ',
        () =>
          '<script type="application/json" id="zoo-design">' +
          JSON.stringify(value).replaceAll('<', '\\u003c') +
          '</script><main ',
      )
    const active = (name) => frame.getByRole('application', { name, exact: true }).waitFor()
    const stage = frame.locator('canvas')
    await load(propose(proposal))
    await active('我的动物')
    await stage.press('Escape')
    await active(save.pet.name + '（你的动物）')
    await load(propose({ ...proposal, subscriptions: {} }))
    await active('编辑动物')
    await stage.press('Escape')
    await active(save.pet.name + '（你的动物）')
    await load(propose(proposal))
    await active('我的动物')
    await frame.evaluate(() => {
      const clipboardData = new DataTransfer()
      clipboardData.setData('text/plain', '{"color":"#86d5af","species":"axolotl"}')
      window.dispatchEvent(new ClipboardEvent('paste', { clipboardData }))
    })
    await frame.waitForFunction(() => {
      const canvas = document.querySelector('canvas')
      const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
      return pixels.some((v, i) => i % 4 === 0 && v === 134 && pixels[i + 1] === 213 && pixels[i + 2] === 175)
    })
    await stage.press('Tab')
    await active('保存')
    await stage.press('Enter')
    await active('云朵（你的动物）')
    const unsafe = { ...save.pet, sketch: 'function drawAnimal(p,z){fetch("https://example.invalid/")}' }
    await show(withSave({ ...save, pet: unsafe }), 'Milo')
    assert.equal(await frame.locator('html').getAttribute('lang'), 'en')
    assert.deepEqual(requests, [])
    // A chat host may block the external bundle. Reproduce the documented
    // host adaptation in a fresh document without an extra seed, CDN or API.
    await page.route(bundle, (route) => route.abort('blockedbyclient'), { times: 1 })
    await load(compact)
    assert.deepEqual(requests, [bundle])
    assert.equal(await frame.locator('canvas').count(), 0)
    await show(inline, 'Milo')
    await frame.evaluate(() => {
      try {
        localStorage.getItem('zoo:local:v1')
      } catch (error) {
        if (error.name === 'SecurityError') return
        throw error
      }
      throw Error('Expected blocked persistent storage in the chat sandbox')
    })
    assert.equal(await frame.locator('script').count(), 1)
    assert.deepEqual(await frame.locator('canvas').boundingBox(), { x: 0, y: 0, ...viewport })
    await play(page, frame, mobile)
    assert.deepEqual(requests, [bundle], 'The inline preview should make no requests')
    // A size-limited host can load the same script once. Use the built asset
    // as the response so this test never needs access to the live site.
    await page.route(bundle, (route) =>
      route.fulfill({
        contentType: 'application/javascript',
        headers: { 'access-control-allow-origin': '*' },
        body: script,
      }),
    )
    await show(compact, 'Milo')
    await play(page, frame, mobile)
    assert.deepEqual(requests, [bundle, bundle])
    assert.deepEqual(
      page.frames().map((f) => f.url()),
      [host, 'about:srcdoc'],
    )
    assert.deepEqual(errors, [])
    await page.close()
  }
  console.log('Zoo.html and the interactive chat app passed offline animation, drag, tap, edit and save checks.')
} finally {
  await browser.close()
}

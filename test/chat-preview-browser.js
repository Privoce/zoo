// Simulate a first-time chat attachment. Render the official file offline, with no server or storage.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { setupPrompt } from '../public/design.js'

const read = (name) => readFileSync(new URL('../dist/' + name, import.meta.url), 'utf8')
const browser = await chromium.launch({ channel: process.env.ZOO_BROWSER || 'chrome' })
try {
  for (const mobile of [false, true]) {
    const prompt = setupPrompt((en, zh) => (mobile ? zh : en))
    const [file] = prompt.match(/https:\/\/[^\s]+/g)
    assert.equal(file, 'https://zoo.voce.chat/Zoo.html')
    const html = read(new URL(file).pathname.slice(1))
    assert.doesNotMatch(html, /id="starter-preview"|<figcaption>|<svg\s+viewBox="-60/)
    const viewport = mobile ? { width: 375, height: 700 } : { width: 780, height: 580 }
    const page = await browser.newPage({
      viewport,
      locale: 'en-US',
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
    page.on('request', (request) => errors.push(request.url()))
    const frame = page.frameLocator('iframe')
    async function show(source, name) {
      await page.locator('iframe').evaluate((el, text) => {
        el.srcdoc = text
      }, source)
      const canvas = frame.getByRole('application', { name: name + ' (yours), Capybara', exact: true })
      await canvas.waitFor()
      assert.equal(await canvas.evaluate((el) => el.tagName), 'CANVAS')
      assert.equal(await frame.locator('canvas').count(), 1)
      assert.equal(await frame.locator('#starter-preview, #script-notice, svg, img, iframe, a').count(), 0)
    }
    await show(html, 'Milo')
    const data = html.match(/<script type="application\/json" id="zoo-data">([^<]+)<\/script>/)[1]
    const edited = JSON.parse(data)
    edited.pet.name = '栗子'
    edited.pet.color = '#ffd93d'
    await show(
      html.replace(data, () => JSON.stringify(edited)),
      '栗子',
    )
    assert.deepEqual(
      page.frames().map((f) => f.url()),
      [host, 'about:srcdoc'],
    )
    assert.deepEqual(errors, [])
    await page.close()
  }
  console.log('Full Zoo.html passed offline desktop, touch and JSON edit checks in a chat sandbox.')
} finally {
  await browser.close()
}

// Run the exact starter block in an opaque preview, with no real network or storage.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { site } from '../public/origins.js'

const dist = (name) => readFileSync(new URL('../dist/' + name, import.meta.url), 'utf8')
const block = (lang) => dist('start.' + lang + '.md').match(/```html\n([\s\S]*?)\n```/)[1]
const html = block('en')
assert.equal(block('zh'), html)
const host = 'https://chat-preview.test/'
const script = site + '/chat.js'
const code = dist('chat.js')
const browser = await chromium.launch({ channel: process.env.ZOO_BROWSER || 'chrome' })
try {
  for (const blocked of [false, true]) {
    const page = await browser.newPage({ locale: 'en-US', reducedMotion: 'reduce' })
    page.setDefaultTimeout(6000)
    const errors = []
    const requests = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('popup', () => errors.push('Unexpected popup'))
    await page.context().route('**/*', (route) => {
      const url = route.request().url()
      requests.push(url)
      if (blocked || url !== script) return route.abort()
      return route.fulfill({
        contentType: 'text/javascript',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: code,
      })
    })
    await page.route(host, (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: '<iframe sandbox="allow-scripts" width="780" height="580" srcdoc="<main></main>"></iframe>',
      }),
    )
    await page.goto(host)
    // Attach request interception to the isolated frame before it loads the block.
    await page.locator('iframe').evaluate((el, source) => {
      el.srcdoc = source
    }, html)
    const frame = page.frameLocator('iframe')
    if (blocked) {
      for (const name of ['Milo', 'Capybara']) await frame.getByText(name).waitFor()
      assert.equal(await frame.locator('a[href]').count(), 0)
    } else {
      await frame.getByRole('application', { name: 'Milo (yours), Capybara' }).waitFor()
      const canvas = frame.locator('canvas')
      assert.equal(await canvas.count(), 1)
      assert.ok(
        await canvas.evaluate((el) => {
          const data = el.getContext('2d').getImageData(0, 0, el.width, el.height).data
          const colors = new Set([0x8297b1, 0xd9975e])
          for (let i = 0; i < data.length && colors.size; i += 4)
            colors.delete((data[i] << 16) | (data[i + 1] << 8) | data[i + 2])
          return !colors.size
        }),
        'The preview paints both animals',
      )
      await canvas.press('Shift+Tab')
      await canvas.press('Enter')
      await frame.locator('canvas[aria-label="Settings"][aria-description]').waitFor()
    }
    assert.deepEqual(requests, [script])
    assert.deepEqual(
      page.frames().map((f) => f.url()),
      [host, 'about:srcdoc'],
    )
    assert.deepEqual(errors, [])
    await page.close()
  }
  console.log('Chat preview passed sandboxed p5, Settings and blocked-network fallback checks.')
} finally {
  await browser.close()
}

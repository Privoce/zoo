// Run the exact starter block offline, in an opaque frame with no storage.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'

const read = (name) => readFileSync(new URL('../' + name, import.meta.url), 'utf8')
const html = read('examples/chat-preview.html').trim()
if (!process.argv.includes('--example-only')) {
  for (const lang of ['en', 'zh']) {
    const guide = read('dist/start.' + lang + '.md')
    assert.equal(guide.match(/```html\n([\s\S]*?)\n```/)?.[1], html, lang + ' preview differs from example')
  }
}
const json = html.match(/<script type="application\/json" id="zoo-data">([\s\S]*?)<\/script>/)[1]
const data = JSON.parse(json)
assert.deepEqual(data, {
  pet: { name: 'Milo', species: 'cat', color: '#8297b1' },
  subscriptions: { creator_suhan1996: 'adopt' },
})
function edit(patch) {
  const revised = { ...data, pet: { ...data.pet, ...patch } }
  return html.replace(json, () => JSON.stringify(revised).replaceAll('<', '\\u003c'))
}

const browser = await chromium.launch({ channel: process.env.ZOO_BROWSER || 'chrome' })
try {
  for (const mobile of [false, true]) {
    const viewport = mobile ? { width: 375, height: 700 } : { width: 780, height: 580 }
    const page = await browser.newPage({ viewport, offline: true, isMobile: mobile, hasTouch: mobile })
    page.setDefaultTimeout(6000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('popup', () => errors.push('Unexpected popup'))
    await page.context().route('**/*', (route) => {
      errors.push('Unexpected request ' + route.request().url())
      return route.abort()
    })
    const host = 'https://chat-preview.test/'
    await page.route(
      host,
      (route) =>
        route.fulfill({
          contentType: 'text/html',
          body:
            '<meta name="viewport" content="width=device-width,initial-scale=1">' +
            '<iframe sandbox="allow-scripts" style="position:fixed;inset:0;width:100%;height:100%;border:none"></iframe>',
        }),
      { times: 1 },
    )
    await page.goto(host)
    const frame = page.frameLocator('iframe')
    const show = async (source, name, color) => {
      await page.locator('iframe').evaluate((el, text) => {
        el.srcdoc = text
      }, source)
      const pet = frame.getByRole('button', { name, exact: true })
      await pet.waitFor()
      const capybara = frame.getByRole('button', { name: 'Capybara', exact: true })
      for (const [button, expected] of [
        [pet, color],
        [capybara, 'rgb(217, 151, 94)'],
      ]) {
        const svg = button.locator('svg')
        const box = await svg.boundingBox()
        assert.ok(box.width > 125 && box.height > 125)
        assert.ok(box.x >= 0 && box.x + box.width <= viewport.width)
        assert.ok(box.y >= 0 && box.y + box.height <= viewport.height)
        assert.equal(
          await svg
            .locator('path')
            .first()
            .evaluate((el) => getComputedStyle(el).fill),
          expected,
        )
      }
      assert.equal(await frame.locator('a,iframe,img,script[src]').count(), 0)
    }

    await show(html, 'Milo', 'rgb(130, 151, 177)')
    for (const button of await frame.getByRole('button').all()) {
      assert.equal(await button.locator('g').evaluate((el) => getComputedStyle(el).animationName), 'blink')
      if (mobile) await button.tap()
      else await button.click()
      assert.ok(await button.locator('svg').evaluate((el) => el.getAnimations().length > 0))
    }

    await show(edit({ name: '栗子', color: '#ffd93d' }), '栗子', 'rgb(255, 217, 61)')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const label = '</script><img src=x>'
    await show(edit({ name: label, color: 'none' }), label, 'rgb(130, 151, 177)')
    assert.equal(
      await frame
        .locator('g')
        .first()
        .evaluate((el) => getComputedStyle(el).animationName),
      'none',
    )
    assert.deepEqual(
      page.frames().map((f) => f.url()),
      [host, 'about:srcdoc'],
    )
    assert.deepEqual(errors, [])
    await page.close()
  }
  console.log('Chat preview passed offline desktop, touch and JSON edit checks.')
} finally {
  await browser.close()
}

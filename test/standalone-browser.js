// Exercise the exact download in a fresh browser profile with no local server.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { starterAnimal } from '../public/starter.js'

const file = new URL('../dist/Zoo.html', import.meta.url).href
const browser = await chromium.launch({ channel: process.env.ZOO_BROWSER || 'chrome' })
try {
  const page = await browser.newPage({ locale: 'en-US', offline: true, reducedMotion: 'reduce' })
  page.setDefaultTimeout(6000)
  const errors = []
  const catalogURL = 'https://zoo.voce.chat/api/catalog.json'
  let requests = 0
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.location().url === catalogURL && message.text().includes('ERR_INTERNET_DISCONNECTED')) return
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.route('**/*', (route) => {
    if (route.request().url() === file) return route.continue()
    if (route.request().url() === catalogURL) {
      const request = route.request()
      requests++
      assert.equal(request.method(), 'GET')
      assert.equal(request.postData(), null)
      assert.equal(request.headers().referer, undefined)
      assert.equal(request.headers().cookie, undefined)
      return route.abort('internetdisconnected')
    }
    errors.push('Unexpected dependency ' + route.request().url())
    return route.abort()
  })
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: (text) => (window.copied = text) },
    })
    // Observe the current p5 frame, never a label from an earlier panel.
    const context = CanvasRenderingContext2D.prototype
    const fill = context.fillText
    let labels
    context.fillText = function (text, x, y, ...args) {
      fill.call(this, text, x, y, ...args)
      if (!this.canvas.isConnected) return
      if (!labels) {
        labels = new Map()
        queueMicrotask(() => {
          window.frame = labels
          labels = null
        })
      }
      const bounds = this.measureText(text)
      const point = this.getTransform().transformPoint({
        x: x + (bounds.actualBoundingBoxRight - bounds.actualBoundingBoxLeft) / 2,
        y,
      })
      labels.set(text, { x: point.x / devicePixelRatio, y: point.y / devicePixelRatio })
    }
  })
  async function painted(name) {
    try {
      return await page.waitForFunction((key) => window.frame?.get(key), name)
    } catch (cause) {
      throw new Error('Missing canvas label ' + name, { cause })
    }
  }
  async function click(name) {
    const { x, y } = await (await painted(name)).jsonValue()
    await page.mouse.click(x, y)
  }
  async function roster(names) {
    await page.locator('canvas[aria-label="' + names + '"]').waitFor()
    assert.equal(await page.locator('canvas').count(), 1)
  }
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('zoo:local:v1')))
  await page.goto(file)
  await roster('Milo (yours), Capybara')
  assert.deepEqual(errors, [])
  assert.equal(requests, 0)
  await click('Settings')
  await click('Adopt an animal')
  await painted('Couldn’t refresh. Showing saved animals.')
  assert.equal(requests, 1)
  await click('Yuzu')
  await click('Adopt')
  await painted('Remove from my Zoo')
  await page.reload()
  await roster('Milo (yours), Capybara, Yuzu')
  const before = await saved()
  assert.deepEqual(before.pet, starterAnimal)
  await click('Settings')
  await click('My character')
  await click('Edit')
  await click('Copy prompt')
  await page.waitForFunction(() => window.copied)
  const prompt = await page.evaluate(() => window.copied)
  assert.deepEqual(JSON.parse(prompt.split('\n').at(-1)), starterAnimal)
  assert.doesNotMatch(prompt, /creator_|Yuzu|subscriptions|node edit\.mjs|design_animal|file:\/\//)

  async function preview(reply) {
    await click('Paste reply')
    await page.getByLabel('Paste reply').fill(JSON.stringify(reply))
    await click('Preview')
  }
  await preview({ name: 'Pip', subscriptions: {} })
  await painted('Ask for a new animal preview.')
  assert.deepEqual(await saved(), before)
  const fox = { species: 'fox', name: 'Pip', color: '#91d9bd' }
  await preview(fox)
  await painted('Pip')
  await painted('Save')
  assert.deepEqual(await saved(), before, 'A preview must leave the saved animal intact')
  await page.reload()
  await painted('Pip')
  await painted('Save')
  assert.deepEqual(await saved(), before, 'Refreshing a pasted AI preview must leave it unsaved')
  await click('Save')
  await roster('Pip (yours), Capybara, Yuzu')
  await page.reload()
  await roster('Pip (yours), Capybara, Yuzu')
  assert.deepEqual(await saved(), { ...before, pet: fox })
  assert.deepEqual(errors, [])
  await click('Settings')
  await click('My character')
  await click('Choose a starter')
  await click('Dog')
  await painted('Copy to edit this look')
  await painted('Paste into your current AI chat to continue.')
  await click('Copy to edit this look')
  await painted('Paste reply')
  const picked = await page.evaluate(() => JSON.parse(window.copied.split('\n').at(-1)))
  assert.equal(picked.species, 'dog')
  await page.evaluate(() => {
    navigator.clipboard.readText = async () => '{"name":"Clover","color":"#a4c99f"}'
  })
  await click('Paste reply')
  await painted('Clover')
  assert.deepEqual((await saved()).pet, fox)
  await click('Save')
  await painted('Edit')
  assert.deepEqual((await saved()).pet, { name: 'Clover', species: 'dog', color: '#a4c99f' })
  // With file storage blocked, the canvas should still work and warn before Save.
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Blocked', 'SecurityError')
      },
    })
  })
  await page.reload()
  await roster('Milo (yours), Capybara')
  await click('Settings')
  await click('My character')
  await click('Edit')
  await preview(fox)
  await painted('Changes last only in this view.')
  assert.deepEqual(errors, [])
  assert.equal(requests, 1, 'local editing, adopting and reloading make no extra requests')
  console.log('Zoo.html passed offline fallback, local adoption, chat editing, preview and reload.')
} finally {
  await browser.close()
}

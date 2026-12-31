// Exercise the exact download in a fresh browser profile with no local server.
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { starterAnimal } from '../public/starter.js'

const file = new URL('../dist/Zoo.html', import.meta.url).href
const browser = await chromium.launch({ channel: process.env.ZOO_BROWSER || 'chrome' })
const folder = mkdtempSync(join(tmpdir(), 'zoo-file-'))
try {
  const options = { locale: 'en-US', offline: true, reducedMotion: 'reduce' }
  let page = await browser.newPage(options)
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
  function observeCanvas() {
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
  }
  await page.addInitScript(observeCanvas)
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
    assert.equal(await page.locator('#starter-preview, #script-notice').count(), 0)
  }
  async function adoptYuzu() {
    await click('Settings')
    await click('Adopt an animal')
    await painted('Couldn’t refresh. Showing saved animals.')
    // The last gallery row moves below the viewport as new profiles arrive.
    await page.mouse.move(1100, 500)
    await page.mouse.wheel(0, 10000)
    await page.waitForFunction(() => window.frame?.get('Yuzu')?.y < innerHeight - 8)
    await click('Yuzu')
    await painted('by')
    await click('Adopt')
    await click('Just adopt')
    await painted('Remove from my Zoo')
  }
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('zoo:local:v1')))
  await page.goto(file)
  await roster('Milo (yours), Capybara')
  assert.deepEqual(errors, [])
  assert.equal(requests, 0)
  await adoptYuzu()
  assert.equal(requests, 1)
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
    if (!(await page.getByLabel('Paste reply').count())) {
      await click('Paste reply')
      await painted('Paste the animal from your chat')
      await click('Paste reply')
    }
    await page.getByLabel('Paste reply').fill(JSON.stringify(reply))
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
  await page.close()

  // Change only the JSON in a new copy. Its original CSP hashes must still work.
  const path = pathToFileURL(join(folder, 'Zoo.html'))
  const defaults = { pet: starterAnimal, subscriptions: { creator_suhan1996: 'adopt' } }
  const seed = {
    pet: { name: '小米', species: 'cat', color: '#c4b8ff' },
    subscriptions: { 'creator_zoo-yuzu': 'follow' },
  }
  const html = readFileSync(new URL(file), 'utf8')
  const start = '<script type="application/json" id="zoo-data">'
  const marker = start + JSON.stringify(defaults) + '</script>'
  assert.equal(html.split(marker).length, 2)
  assert.equal(html.indexOf(marker), html.indexOf('<script'))
  function edit(data) {
    const json = typeof data === 'string' ? data : JSON.stringify(data).replaceAll('<', '\\u003c')
    writeFileSync(
      path,
      html.replace(marker, () => start + json + '</script>'),
    )
  }
  edit(seed)
  const context = await browser.newContext(options)
  context.setDefaultTimeout(6000)
  await context.addInitScript(observeCanvas)
  page = await context.newPage()
  await page.goto(path.href)
  await roster('小米 (yours), Yuzu')
  const imported = { pet: seed.pet, subscriptions: { 'creator_zoo-yuzu': 'adopt' }, imports: [] }
  assert.deepEqual(await saved(), imported)

  // A local AI can navigate the existing file tab without a helper process.
  await page.goto(path.href + '#design=1&name=Violet&color=bb77ff')
  await painted('Violet')
  assert.equal(page.url(), path.href)
  await page.reload()
  await painted('Violet')
  await painted('Save')
  assert.deepEqual(await saved(), imported)
  await click('Save')
  await roster('Violet (yours), Yuzu')
  await page.close()
  page = await context.newPage()
  await page.goto(path.href)
  await roster('Violet (yours), Yuzu')
  const violet = { ...seed.pet, name: 'Violet', color: '#bb77ff' }
  assert.deepEqual(await saved(), { ...imported, pet: violet })

  // Editing only adoptions on disk preserves the in-app pet. The opposite
  // holds after the user adopts Yuzu in the viewer and an AI changes the pet.
  edit({ subscriptions: defaults.subscriptions, pet: seed.pet })
  await page.reload()
  await roster('Violet (yours), Capybara')
  assert.deepEqual((await saved()).pet, violet)
  await adoptYuzu()
  const maple = {
    name: 'Maple',
    color: '#c98855',
    species: 'fox',
    sketch: 'function drawAnimal(p,z){p.fill(z.color);p.circle(0,0,60);if(z.t<2){p.circle(0,5,3)}}',
  }
  edit({ ...defaults, pet: maple })
  await page.reload()
  await roster('Maple (yours), Capybara, Yuzu')
  assert.deepEqual((await saved()).pet, maple)
  const previous = await saved()
  for (const invalid of ['{"pet":', { pet: { ...maple, sketch: 'alert(1)' }, subscriptions: {} }]) {
    edit(invalid)
    await page.reload()
    await roster('Maple (yours), Capybara, Yuzu')
    assert.deepEqual(await saved(), previous)
  }
  // Undo on disk is a real edit, even when restoring the original defaults.
  edit(seed)
  await page.reload()
  await roster('小米 (yours), Yuzu')
  edit(defaults)
  await page.reload()
  await roster('Milo (yours), Capybara')
  // Replacing a customized file with a different official release must
  // not behave like deliberately reverting the JSON in the same release.
  edit(seed)
  await page.reload()
  await roster('小米 (yours), Yuzu')
  await page.evaluate(() => localStorage.setItem('zoo:file-release:v1', 'previous-version'))
  edit(defaults)
  await page.reload()
  await roster('小米 (yours), Yuzu')
  assert.deepEqual(await saved(), imported)
  // A previous single-file version did not keep any file metadata.
  await page.evaluate((data) => {
    localStorage.removeItem('zoo:file:v1')
    localStorage.setItem('zoo:local:v1', JSON.stringify(data))
  }, previous)
  await page.reload()
  await roster('Maple (yours), Capybara, Yuzu')
  assert.deepEqual(await saved(), previous)
  edit(seed)
  await page.evaluate(() => localStorage.setItem('zoo:local:v1', 'incomplete'))
  await page.reload()
  await roster('Milo (yours), Capybara')
  assert.equal(await page.evaluate(() => localStorage.getItem('zoo:local:v1')), 'incomplete')
  // A chat can display the same complete file in a sandbox without a file URL.
  const attachment = await browser.newPage(options)
  attachment.setDefaultTimeout(6000)
  const host = 'https://attachment.test/'
  await attachment.route(host, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<iframe sandbox="allow-scripts" width="390" height="700"></iframe>',
    }),
  )
  await attachment.goto(host)
  const urls = []
  attachment.on('request', (r) => urls.push(r.url()))
  const frame = attachment.frameLocator('iframe')
  async function attach(sandbox, source) {
    await attachment.locator('iframe').evaluate(
      (el, { sandbox, source }) =>
        new Promise((resolve) => {
          el.onload = () => resolve()
          el.setAttribute('sandbox', sandbox)
          el.srcdoc = source
        }),
      { sandbox, source },
    )
  }
  const customized = readFileSync(path, 'utf8')
  await attach('allow-scripts', customized)
  await frame.getByRole('application', { name: '小米 (yours), Yuzu' }).waitFor()
  assert.equal(await frame.locator('#starter-preview, #script-notice').count(), 0)

  // An attachment may prohibit scripts, strip them, or omit only the module.
  // A blocked viewer should only explain why the real Zoo cannot run.
  for (const [sandbox, source] of [
    ['', customized],
    ['allow-scripts', html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')],
    ['allow-scripts', html.replace(/<script type="module">[\s\S]*?<\/script>/, '')],
  ]) {
    await attach(sandbox, source)
    const notice = frame.getByRole('status')
    await notice.waitFor()
    assert.equal(await notice.innerText(), 'Zoo needs an HTML preview that runs JavaScript.')
    assert.equal(await frame.locator('button, a, canvas, iframe, img, svg, #starter-preview').count(), 0)
    assert.doesNotMatch(await frame.locator('body').innerText(), /Milo|Capybara|Starter preview/)
  }
  assert.deepEqual(urls, [])
  console.log('Zoo.html passed offline editing, migration, reload, reopen and previews with or without scripts.')
} finally {
  await browser.close()
  rmSync(folder, { recursive: true, force: true })
}
